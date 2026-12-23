using System.Text.Json;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoSharedCache : ISharedCache
{
    public const string CollectionName = "shared_cache";

    private readonly IMongoCollection<SharedCacheDocument> _collection;
    private readonly ILogger<MongoSharedCache> _logger;

    public MongoSharedCache(MongoCollectionFactory collections, ILogger<MongoSharedCache> logger)
    {
        _collection = collections.GetCollectionOutsideTransactions<SharedCacheDocument>(CollectionName);
        _logger = logger;
    }

    public async Task<SharedCacheEntry<T>?> TryGetAsync<T>(string key, CancellationToken ct = default)
    {
        try
        {
            var document = await _collection
                .Find(entry => entry.Id == key)
                .FirstOrDefaultAsync(ct)
                .ConfigureAwait(false);
            if (document is null || document.ExpiresAt <= DateTime.UtcNow)
                return null;

            var value = JsonSerializer.Deserialize<T>(document.Payload);
            return value is null
                ? null
                : new SharedCacheEntry<T>(value, new DateTimeOffset(document.ExpiresAt, TimeSpan.Zero));
        }
        catch (Exception ex) when (ex is MongoException or TimeoutException or JsonException)
        {
            _logger.LogWarning(ex, "Shared cache unreadable for {Key}", key);
            return null;
        }
    }

    public async Task<IReadOnlyDictionary<string, SharedCacheEntry<T>>> TryGetManyAsync<T>(
        IReadOnlyCollection<string> keys,
        CancellationToken ct = default)
    {
        var found = new Dictionary<string, SharedCacheEntry<T>>();
        if (keys.Count == 0)
            return found;
        try
        {
            var documents = await _collection
                .Find(Builders<SharedCacheDocument>.Filter.In(entry => entry.Id, keys))
                .ToListAsync(ct)
                .ConfigureAwait(false);
            var now = DateTime.UtcNow;
            foreach (var document in documents)
            {
                if (document.ExpiresAt <= now)
                    continue;
                var value = JsonSerializer.Deserialize<T>(document.Payload);
                if (value is not null)
                    found[document.Id] = new SharedCacheEntry<T>(value, new DateTimeOffset(document.ExpiresAt, TimeSpan.Zero));
            }
        }
        catch (Exception ex) when (ex is MongoException or TimeoutException or JsonException)
        {
            _logger.LogWarning(ex, "Shared cache unreadable for {Count} keys", keys.Count);
        }
        return found;
    }

    public async Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken ct = default)
    {
        var document = DocumentOf(key, value, DateTime.UtcNow.Add(ttl));
        try
        {
            await _collection
                .ReplaceOneAsync(entry => entry.Id == key, document, new ReplaceOptions { IsUpsert = true }, ct)
                .ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is MongoException or TimeoutException)
        {
            _logger.LogWarning(ex, "Shared cache not written for {Key}", key);
        }
    }

    public Task SetWithinCapacityAsync<T>(string key, T value, TimeSpan ttl, long maxEntries, CancellationToken ct = default) =>
        SetManyWithinCapacityAsync(new Dictionary<string, T> { [key] = value }, ttl, maxEntries, ct);

    public async Task SetManyWithinCapacityAsync<T>(
        IReadOnlyDictionary<string, T> values,
        TimeSpan ttl,
        long maxEntries,
        CancellationToken ct = default)
    {
        if (values.Count == 0)
            return;

        try
        {
            var room = maxEntries - await _collection.EstimatedDocumentCountAsync(cancellationToken: ct).ConfigureAwait(false);
            if (room < values.Count)
                _logger.LogInformation("Shared cache full, room for {Room} of {Count} entries", Math.Max(room, 0), values.Count);
            if (room <= 0)
                return;

            var expiresAt = DateTime.UtcNow.Add(ttl);
            var writes = values
                .Take((int)Math.Min(room, values.Count))
                .Select(entry => new ReplaceOneModel<SharedCacheDocument>(
                    Builders<SharedCacheDocument>.Filter.Eq(document => document.Id, entry.Key),
                    DocumentOf(entry.Key, entry.Value, expiresAt))
                {
                    IsUpsert = true,
                });
            await _collection.BulkWriteAsync(writes, new BulkWriteOptions { IsOrdered = false }, ct).ConfigureAwait(false);
        }
        catch (Exception ex) when (ex is MongoException or TimeoutException)
        {
            _logger.LogWarning(ex, "Shared cache not written for {Count} entries, kept in memory only", values.Count);
        }
    }

    private static SharedCacheDocument DocumentOf<T>(string key, T value, DateTime expiresAt) => new()
    {
        Id = key,
        Payload = JsonSerializer.Serialize(value),
        ExpiresAt = expiresAt,
    };
}
