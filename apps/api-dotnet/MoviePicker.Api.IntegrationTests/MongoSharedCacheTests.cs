using Microsoft.Extensions.DependencyInjection;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class MongoSharedCacheTests : IClassFixture<MoviePickerApplicationFactory>
{
    private sealed record Snapshot(string Title, int Runtime);

    private readonly MoviePickerApplicationFactory _factory;

    public MongoSharedCacheTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private ISharedCache Cache() => _factory.Services.GetRequiredService<ISharedCache>();

    private async Task<SharedCacheDocument?> ReadAsync(string key)
    {
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        return await database
            .GetCollection<SharedCacheDocument>(MongoSharedCache.CollectionName)
            .Find(entry => entry.Id == key)
            .FirstOrDefaultAsync();
    }

    [Fact]
    public void ProductionCache_IsTheMongoBackedOne()
    {
        Assert.IsType<MongoSharedCache>(Cache());
    }

    [Fact]
    public async Task SetAsync_ThenTryGet_RoundTripsThroughJson()
    {
        var key = "snapshot:" + Guid.NewGuid().ToString("N");

        await Cache().SetAsync(key, new List<Snapshot> { new("Heat", 170) }, TimeSpan.FromMinutes(5));
        var entry = await Cache().TryGetAsync<IReadOnlyList<Snapshot>>(key);

        Assert.Equal(new Snapshot("Heat", 170), Assert.Single(entry!.Value));
        Assert.InRange(entry.ExpiresAt, DateTimeOffset.UtcNow.AddMinutes(4), DateTimeOffset.UtcNow.AddMinutes(6));
    }

    [Fact]
    public async Task TryGetManyAsync_ReadsTheLiveKeysInOneQuery_AndSkipsExpiredAndUnknownOnes()
    {
        var live = "snapshot:" + Guid.NewGuid().ToString("N");
        var stale = "snapshot:" + Guid.NewGuid().ToString("N");
        var missing = "snapshot:" + Guid.NewGuid().ToString("N");
        await Cache().SetAsync(live, new Snapshot("Heat", 170), TimeSpan.FromMinutes(5));
        await Cache().SetAsync(stale, new Snapshot("Old", 90), TimeSpan.FromSeconds(-1));

        var found = await Cache().TryGetManyAsync<Snapshot>([live, stale, missing]);

        var entry = Assert.Single(found);
        Assert.Equal(live, entry.Key);
        Assert.Equal(new Snapshot("Heat", 170), entry.Value.Value);
        Assert.InRange(entry.Value.ExpiresAt, DateTimeOffset.UtcNow.AddMinutes(4), DateTimeOffset.UtcNow.AddMinutes(6));
    }

    private async Task<long> StoredEntriesAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        return await database
            .GetCollection<SharedCacheDocument>(MongoSharedCache.CollectionName)
            .EstimatedDocumentCountAsync();
    }

    [Fact]
    public async Task SetWithinCapacityAsync_BelowTheCap_WritesTheEntry()
    {
        var key = "tmdb-enrich-v5:movie:FR:fr-FR:" + Guid.NewGuid().ToString("N");

        await Cache().SetWithinCapacityAsync(key, new Snapshot("Heat", 170), TimeSpan.FromMinutes(5), await StoredEntriesAsync() + 1);

        Assert.NotNull(await ReadAsync(key));
    }

    [Fact]
    public async Task SetWithinCapacityAsync_AtTheCap_WritesNothing()
    {
        await Cache().SetAsync("snapshot:" + Guid.NewGuid().ToString("N"), new Snapshot("Heat", 170), TimeSpan.FromMinutes(5));
        var key = "tmdb-enrich-v5:movie:FR:fr-FR:" + Guid.NewGuid().ToString("N");

        await Cache().SetWithinCapacityAsync(key, new Snapshot("Heat", 170), TimeSpan.FromMinutes(5), await StoredEntriesAsync());

        Assert.Null(await ReadAsync(key));
    }

    [Fact]
    public async Task SetManyWithinCapacityAsync_BelowTheCap_WritesEveryEntryAndReplacesTheKnownOnes()
    {
        var known = "tmdb-enrich-v5:movie:FR:fr-FR:" + Guid.NewGuid().ToString("N");
        var added = "tmdb-enrich-v5:movie:FR:fr-FR:" + Guid.NewGuid().ToString("N");
        await Cache().SetAsync(known, new Snapshot("Old", 90), TimeSpan.FromMinutes(5));

        await Cache().SetManyWithinCapacityAsync(
            new Dictionary<string, Snapshot> { [known] = new("Heat", 170), [added] = new("Alien", 117) },
            TimeSpan.FromMinutes(5),
            await StoredEntriesAsync() + 2);

        var found = await Cache().TryGetManyAsync<Snapshot>([known, added]);
        Assert.Equal(new Snapshot("Heat", 170), found[known].Value);
        Assert.Equal(new Snapshot("Alien", 117), found[added].Value);
        Assert.InRange(found[added].ExpiresAt, DateTimeOffset.UtcNow.AddMinutes(4), DateTimeOffset.UtcNow.AddMinutes(6));
    }

    [Fact]
    public async Task SetManyWithinCapacityAsync_RoomForOne_WritesOnlyOne()
    {
        var keys = Enumerable.Range(0, 3).Select(_ => "tmdb-enrich-v5:movie:FR:fr-FR:" + Guid.NewGuid().ToString("N")).ToList();

        await Cache().SetManyWithinCapacityAsync(
            keys.ToDictionary(key => key, _ => new Snapshot("Heat", 170)),
            TimeSpan.FromMinutes(5),
            await StoredEntriesAsync() + 1);

        Assert.Single(await Cache().TryGetManyAsync<Snapshot>(keys));
    }

    [Fact]
    public async Task SetManyWithinCapacityAsync_NothingToStore_DoesNothing()
    {
        var before = await StoredEntriesAsync();

        await Cache().SetManyWithinCapacityAsync(new Dictionary<string, Snapshot>(), TimeSpan.FromMinutes(5), long.MaxValue);

        Assert.Equal(before, await StoredEntriesAsync());
    }

    [Fact]
    public async Task SetAsync_Twice_ReplacesTheEntry()
    {
        var key = "snapshot:" + Guid.NewGuid().ToString("N");

        await Cache().SetAsync(key, "first", TimeSpan.FromMinutes(5));
        await Cache().SetAsync(key, "second", TimeSpan.FromMinutes(5));

        Assert.Equal("second", (await Cache().TryGetAsync<string>(key))?.Value);
        Assert.NotNull(await ReadAsync(key));
    }

    [Fact]
    public async Task TryGetAsync_ExpiredEntry_ReturnsNullBeforeMongoReapsIt()
    {
        var key = "snapshot:" + Guid.NewGuid().ToString("N");

        await Cache().SetAsync(key, "stale", TimeSpan.FromSeconds(-1));

        Assert.Null(await Cache().TryGetAsync<string>(key));
        Assert.NotNull(await ReadAsync(key));
    }

    [Fact]
    public async Task SetAsync_InsideARolledBackTransaction_StillPersistsTheEntry()
    {
        var key = "snapshot:" + Guid.NewGuid().ToString("N");
        using var scope = _factory.Services.CreateScope();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            unitOfWork.ExecuteAsync(async token =>
            {
                await Cache().SetAsync(key, "cached-anyway", TimeSpan.FromMinutes(5), token);
                throw new InvalidOperationException("le metier echoue");
            }));

        Assert.Equal("cached-anyway", (await Cache().TryGetAsync<string>(key))?.Value);
    }

    [Fact]
    public async Task TryGetAsync_UnknownKey_ReturnsNull()
    {
        Assert.Null(await Cache().TryGetAsync<string>("snapshot:" + Guid.NewGuid().ToString("N")));
    }
}
