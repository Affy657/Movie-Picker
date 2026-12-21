using System.Collections.Concurrent;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MongoDB.Bson;
using MongoDB.Driver;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class MongoStoreChangeFeedTests : IClassFixture<MoviePickerApplicationFactory>, IAsyncLifetime
{
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(15);

    private static readonly StoreChangeFeedOptions FastOptions = new()
    {
        AwaitTime = TimeSpan.FromMilliseconds(100),
        RetryDelay = TimeSpan.FromMilliseconds(100),
        IdleCheckInterval = TimeSpan.FromMilliseconds(50)
    };

    private readonly MoviePickerApplicationFactory _factory;
    private readonly AuthTicketCache _tickets = new(new MemoryCache(new MemoryCacheOptions()));
    private readonly RecordingListener _listener = new();
    private readonly IMongoDatabase _database;
    private readonly MongoStoreChangeFeed _feed;

    public MongoStoreChangeFeedTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
        _database = _factory.Services.GetRequiredService<IMongoDatabase>();
        _feed = CreateFeed(_database);
    }

    private MongoStoreChangeFeed CreateFeed(IMongoDatabase database) => new(
        database,
        _tickets,
        TimeProvider.System,
        Options.Create(FastOptions),
        NullLogger<MongoStoreChangeFeed>.Instance);

    public Task InitializeAsync() => _feed.StartAsync(CancellationToken.None);

    public async Task DisposeAsync()
    {
        await _feed.StopAsync(CancellationToken.None);
        _feed.Dispose();
    }

    private static async Task EventuallyAsync(Func<bool> condition, string what)
    {
        using var timeout = new CancellationTokenSource(Patience);
        while (!condition())
        {
            if (timeout.IsCancellationRequested)
                Assert.Fail($"Timed out waiting for: {what}");
            await Task.Delay(20);
        }
    }

    private async Task<IDisposable> ListenUntilLiveAsync()
    {
        var registration = _feed.Listen(_listener);
        await EventuallyAsync(() => _feed.IsLive && _listener.Restarts > 0, "the feed to open");
        return registration;
    }

    private static AuthenticationTicket Ticket(string userId) =>
        new(
            new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, userId)], CookieAuthenticationDefaults.AuthenticationScheme)),
            new AuthenticationProperties(),
            CookieAuthenticationDefaults.AuthenticationScheme);

    private static BsonDocument RawEvent(ObjectId id) =>
        new() { ["_id"] = id, ["slug"] = "feed-" + id, ["writeSeq"] = 0 };

    [Fact]
    public async Task WithoutAnyDemand_StaysClosed()
    {
        await Task.Delay(300);

        Assert.False(_feed.IsLive);
        Assert.Equal(0, _listener.Restarts);
    }

    [Fact]
    public async Task Listening_OpensTheFeedAndClosesItWhenTheLastListenerLeaves()
    {
        var registration = await ListenUntilLiveAsync();

        registration.Dispose();

        await EventuallyAsync(() => !_feed.IsLive, "the feed to close");
    }

    [Fact]
    public async Task EventDocumentWrite_ReachesTheListenerWithTheEventId()
    {
        using var registration = await ListenUntilLiveAsync();
        var eventId = ObjectId.GenerateNewId();
        var events = _database.GetCollection<BsonDocument>("events");

        await events.InsertOneAsync(RawEvent(eventId));
        await events.UpdateOneAsync(
            Builders<BsonDocument>.Filter.Eq("_id", eventId),
            Builders<BsonDocument>.Update.Inc("writeSeq", 1));

        await EventuallyAsync(() => _listener.ChangedEvents.Count(id => id == eventId.ToString()) >= 2, "two event changes");
    }

    [Fact]
    public async Task PresenceWrite_ReachesTheListenerWithItsEventId()
    {
        using var registration = await ListenUntilLiveAsync();
        var eventId = ObjectId.GenerateNewId().ToString();

        using (var scope = _factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<IEventPresenceRepository>()
                .TouchAsync(eventId, ObjectId.GenerateNewId().ToString(), DateTimeOffset.UtcNow.AddSeconds(30));
        }

        await EventuallyAsync(() => _listener.PresenceEvents.Contains(eventId), "a presence change");
    }

    [Fact]
    public async Task WriteToAnUnwatchedCollection_ReachesNoListener()
    {
        using var registration = await ListenUntilLiveAsync();
        var marker = ObjectId.GenerateNewId();

        await _database.GetCollection<BsonDocument>("movies").InsertOneAsync(new BsonDocument { ["_id"] = marker });
        await _database.GetCollection<BsonDocument>("events").InsertOneAsync(RawEvent(marker));

        await EventuallyAsync(() => _listener.ChangedEvents.Contains(marker.ToString()), "the event insert");
        Assert.Single(_listener.ChangedEvents, id => id == marker.ToString());
        Assert.DoesNotContain(marker.ToString(), _listener.PresenceEvents);
    }

    [Fact]
    public async Task SessionDeletedElsewhere_DropsTheCachedTicketAtOnce()
    {
        var sessions = _database.GetCollection<BsonDocument>("auth_sessions");
        var key = ObjectId.GenerateNewId().ToString();
        await sessions.InsertOneAsync(new BsonDocument { ["_id"] = key, ["userId"] = "user-revoked" });
        _tickets.Set(key, Ticket("user-revoked"));
        await EventuallyAsync(() => _feed.IsLive, "the feed to open on session demand");

        await sessions.DeleteOneAsync(Builders<BsonDocument>.Filter.Eq("_id", key));

        await EventuallyAsync(() => _tickets.IsKnownMissing(key), "the session to read as revoked");
        Assert.Null(_tickets.TryGet(key));
    }

    [Fact]
    public async Task SessionRenewedElsewhere_DropsTheCachedTicketWithoutRevokingIt()
    {
        var sessions = _database.GetCollection<BsonDocument>("auth_sessions");
        var key = ObjectId.GenerateNewId().ToString();
        await sessions.InsertOneAsync(new BsonDocument { ["_id"] = key, ["userId"] = "user-renewed" });
        _tickets.Set(key, Ticket("user-renewed"));
        await EventuallyAsync(() => _feed.IsLive, "the feed to open on session demand");

        await sessions.UpdateOneAsync(
            Builders<BsonDocument>.Filter.Eq("_id", key),
            Builders<BsonDocument>.Update.Set("lastSeenAtUtc", DateTime.UtcNow));

        await EventuallyAsync(() => _tickets.TryGet(key) is null, "the cached ticket to drop");
        Assert.False(_tickets.IsKnownMissing(key));
    }

    [Fact]
    public async Task OpeningFails_StaysOffThenRetries()
    {
        var database = new Mock<IMongoDatabase>();
        var attempts = 0;
        database
            .Setup(d => d.WatchAsync(
                It.IsAny<PipelineDefinition<ChangeStreamDocument<BsonDocument>, ChangeStreamDocument<BsonDocument>>>(),
                It.IsAny<ChangeStreamOptions>(),
                It.IsAny<CancellationToken>()))
            .Returns((PipelineDefinition<ChangeStreamDocument<BsonDocument>, ChangeStreamDocument<BsonDocument>> pipeline, ChangeStreamOptions options, CancellationToken ct) =>
                Interlocked.Increment(ref attempts) == 1
                    ? throw new MongoClientException("too many change streams")
                    : _database.WatchAsync(pipeline, options, ct));
        using var feed = CreateFeed(database.Object);
        var listener = new RecordingListener();
        await feed.StartAsync(CancellationToken.None);

        using (feed.Listen(listener))
        {
            await EventuallyAsync(() => feed.IsLive, "the second attempt to open the feed");
            Assert.Equal(2, Volatile.Read(ref attempts));
            Assert.Equal(1, listener.Restarts);
        }

        await feed.StopAsync(CancellationToken.None);
    }

    [Fact]
    public async Task ListenerThatThrows_DoesNotStopTheOthers()
    {
        using var throwing = _feed.Listen(new ThrowingListener());
        using var registration = await ListenUntilLiveAsync();
        var eventId = ObjectId.GenerateNewId();

        await _database.GetCollection<BsonDocument>("events").InsertOneAsync(RawEvent(eventId));

        await EventuallyAsync(() => _listener.ChangedEvents.Contains(eventId.ToString()), "the event insert");
        Assert.True(_feed.IsLive);
    }

    private sealed class RecordingListener : IStoreChangeListener
    {
        private int _restarts;

        public ConcurrentQueue<string> ChangedEvents { get; } = new();

        public ConcurrentQueue<string> PresenceEvents { get; } = new();

        public int Restarts => Volatile.Read(ref _restarts);

        public void OnEventChanged(string eventId) => ChangedEvents.Enqueue(eventId);

        public void OnPresenceChanged(string eventId) => PresenceEvents.Enqueue(eventId);

        public void OnFeedRestarted() => Interlocked.Increment(ref _restarts);
    }

    private sealed class ThrowingListener : IStoreChangeListener
    {
        public void OnEventChanged(string eventId) => throw new InvalidOperationException("listener bug");

        public void OnPresenceChanged(string eventId) => throw new InvalidOperationException("listener bug");

        public void OnFeedRestarted() => throw new InvalidOperationException("listener bug");
    }
}
