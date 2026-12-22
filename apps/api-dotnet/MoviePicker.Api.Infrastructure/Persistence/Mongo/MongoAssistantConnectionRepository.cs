using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoAssistantConnectionRepository(MongoCollectionFactory collections) : IAssistantConnectionRepository
{
    public const string ConnectionsCollectionName = "assistant_connections";
    public const string TokensCollectionName = "assistant_tokens";

    private static readonly string AccessKind = nameof(AssistantTokenKind.Access);
    private static readonly string RefreshKind = nameof(AssistantTokenKind.Refresh);

    private readonly TransactionalCollection<AssistantConnectionDocument> _connections =
        collections.GetCollection<AssistantConnectionDocument>(ConnectionsCollectionName);

    private readonly TransactionalCollection<AssistantTokenDocument> _tokens =
        collections.GetCollection<AssistantTokenDocument>(TokensCollectionName);

    public async Task<AssistantConnection> AddConnectionAsync(AssistantConnection connection, CancellationToken ct = default)
    {
        var doc = new AssistantConnectionDocument
        {
            Id = ObjectId.GenerateNewId().ToString(),
            UserId = connection.UserId,
            ClientId = connection.ClientId,
            ClientName = connection.ClientName,
            Scopes = [.. connection.Scopes],
            CreatedAt = connection.CreatedAt.UtcDateTime,
            LastUsedAt = connection.LastUsedAt.UtcDateTime,
            ExpiresAt = connection.ExpiresAt.UtcDateTime
        };
        await _connections.InsertOneAsync(doc, cancellationToken: ct);
        return ToDomain(doc);
    }

    public async Task<AssistantConnection?> GetConnectionAsync(string connectionId, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(connectionId, out _))
            return null;
        var doc = await _connections.Find(d => d.Id == connectionId).FirstOrDefaultAsync(ct);
        return doc is null ? null : ToDomain(doc);
    }

    public async Task<IReadOnlyList<AssistantConnection>> ListConnectionsAsync(string userId, DateTimeOffset now, CancellationToken ct = default)
    {
        var cutoff = now.UtcDateTime;
        var docs = await _connections.Find(d => d.UserId == userId && d.ExpiresAt > cutoff).ToListAsync(ct);
        return docs.Select(ToDomain).ToList();
    }

    public Task TouchConnectionAsync(string connectionId, DateTimeOffset lastUsedAt, DateTimeOffset expiresAt, CancellationToken ct = default) =>
        _connections.UpdateOneAsync(
            d => d.Id == connectionId,
            Builders<AssistantConnectionDocument>.Update
                .Set(d => d.LastUsedAt, lastUsedAt.UtcDateTime)
                .Set(d => d.ExpiresAt, expiresAt.UtcDateTime),
            cancellationToken: ct);

    public async Task<bool> DeleteConnectionAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(connectionId, out _))
            return false;
        var removed = await _connections.DeleteOneAsync(d => d.Id == connectionId && d.UserId == userId, ct);
        if (removed.DeletedCount == 0)
            return false;
        await _tokens.DeleteManyAsync(d => d.ConnectionId == connectionId, ct);
        return true;
    }

    public Task AddTokenAsync(AssistantToken token, CancellationToken ct = default) =>
        _tokens.InsertOneAsync(new AssistantTokenDocument
        {
            Id = ObjectId.GenerateNewId().ToString(),
            ConnectionId = token.ConnectionId,
            UserId = token.UserId,
            Kind = token.Kind.ToString(),
            TokenHash = token.TokenHash,
            Scopes = [.. token.Scopes],
            CreatedAt = token.CreatedAt.UtcDateTime,
            ExpiresAt = token.ExpiresAt.UtcDateTime,
            ConsumedAt = token.ConsumedAt?.UtcDateTime
        }, cancellationToken: ct);

    public async Task<AssistantToken?> FindActiveAccessTokenAsync(string tokenHash, DateTimeOffset now, CancellationToken ct = default)
    {
        var cutoff = now.UtcDateTime;
        var doc = await _tokens.Find(d => d.TokenHash == tokenHash && d.Kind == AccessKind && d.ExpiresAt > cutoff).FirstOrDefaultAsync(ct);
        return doc is null ? null : ToDomain(doc);
    }

    public async Task<AssistantToken?> FindTokenAsync(string tokenHash, CancellationToken ct = default)
    {
        var doc = await _tokens.Find(d => d.TokenHash == tokenHash).FirstOrDefaultAsync(ct);
        return doc is null ? null : ToDomain(doc);
    }

    public async Task<AssistantRefreshRedemption?> RedeemRefreshTokenAsync(string tokenHash, DateTimeOffset now, CancellationToken ct = default)
    {
        var cutoff = now.UtcDateTime;
        var consumed = await _tokens.FindOneAndUpdateAsync(
            Builders<AssistantTokenDocument>.Filter.Where(d =>
                d.TokenHash == tokenHash && d.Kind == RefreshKind && d.ExpiresAt > cutoff && d.ConsumedAt == null),
            Builders<AssistantTokenDocument>.Update.Set(d => d.ConsumedAt, cutoff),
            new FindOneAndUpdateOptions<AssistantTokenDocument> { ReturnDocument = ReturnDocument.After },
            ct);
        if (consumed is not null)
            return new AssistantRefreshRedemption(ToDomain(consumed), true);
        var replayed = await _tokens.Find(d => d.TokenHash == tokenHash && d.Kind == RefreshKind && d.ExpiresAt > cutoff).FirstOrDefaultAsync(ct);
        return replayed is null ? null : new AssistantRefreshRedemption(ToDomain(replayed), false);
    }

    public async Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return 0;
        var removed = await _connections.DeleteManyAsync(d => d.UserId == userId, ct);
        await _tokens.DeleteManyAsync(d => d.UserId == userId, ct);
        return removed.IsAcknowledged ? removed.DeletedCount : 0;
    }

    private static AssistantConnection ToDomain(AssistantConnectionDocument doc) =>
        new()
        {
            Id = doc.Id,
            UserId = doc.UserId,
            ClientId = doc.ClientId,
            ClientName = doc.ClientName,
            Scopes = doc.Scopes,
            CreatedAt = Utc(doc.CreatedAt),
            LastUsedAt = Utc(doc.LastUsedAt),
            ExpiresAt = Utc(doc.ExpiresAt)
        };

    private static AssistantToken ToDomain(AssistantTokenDocument doc) =>
        new()
        {
            Id = doc.Id,
            ConnectionId = doc.ConnectionId,
            UserId = doc.UserId,
            Kind = Enum.Parse<AssistantTokenKind>(doc.Kind),
            TokenHash = doc.TokenHash,
            Scopes = doc.Scopes,
            CreatedAt = Utc(doc.CreatedAt),
            ExpiresAt = Utc(doc.ExpiresAt),
            ConsumedAt = doc.ConsumedAt is { } consumed ? Utc(consumed) : null
        };

    private static DateTimeOffset Utc(DateTime value) => new(DateTime.SpecifyKind(value, DateTimeKind.Utc));
}
