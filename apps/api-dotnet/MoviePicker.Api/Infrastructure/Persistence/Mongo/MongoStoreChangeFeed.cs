using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class StoreChangeFeedOptions
{
    public TimeSpan AwaitTime { get; set; } = TimeSpan.FromSeconds(1);

    public TimeSpan RetryDelay { get; set; } = TimeSpan.FromMinutes(1);

    public TimeSpan IdleCheckInterval { get; set; } = TimeSpan.FromSeconds(1);
}

public sealed class MongoStoreChangeFeed : BackgroundService, IStoreChangeFeed
{
    private const string EventsCollection = "events";
    private const string SessionsCollection = "auth_sessions";
    private const char PresenceIdSeparator = ':';

    private static readonly BsonDocumentStagePipelineDefinition<ChangeStreamDocument<BsonDocument>, ChangeStreamDocument<BsonDocument>> Pipeline = new(
    [
        new BsonDocument("$match", new BsonDocument
        {
            ["ns.coll"] = new BsonDocument("$in", new BsonArray
            {
                EventsCollection,
                MongoEventPresenceRepository.CollectionName,
                SessionsCollection
            })
        }),
        new BsonDocument("$project", new BsonDocument
        {
            ["operationType"] = 1,
            ["ns"] = 1,
            ["documentKey"] = 1
        })
    ]);

    private readonly IMongoDatabase _database;
    private readonly AuthTicketCache _tickets;
    private readonly TimeProvider _clock;
    private readonly StoreChangeFeedOptions _options;
    private readonly ILogger<MongoStoreChangeFeed> _logger;
    private readonly Lock _gate = new();
    private readonly List<IStoreChangeListener> _listeners = [];
    private readonly WakeSignal _demand = new();
    private volatile bool _live;
    private bool _failing;

    public MongoStoreChangeFeed(
        IMongoDatabase database,
        AuthTicketCache tickets,
        TimeProvider clock,
        IOptions<StoreChangeFeedOptions> options,
        ILogger<MongoStoreChangeFeed> logger)
    {
        _database = database;
        _tickets = tickets;
        _clock = clock;
        _options = options.Value;
        _logger = logger;
    }

    public bool IsLive => _live;

    public IDisposable Listen(IStoreChangeListener listener)
    {
        lock (_gate)
            _listeners.Add(listener);
        _demand.Wake();
        return new Registration(this, listener);
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                if (HasDemand())
                    await FollowOrBackOffAsync(stoppingToken);
                else
                    await _demand.WaitAsync(_options.IdleCheckInterval, _clock, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            _live = false;
        }
    }

    private async Task FollowOrBackOffAsync(CancellationToken stoppingToken)
    {
        try
        {
            await FollowAsync(stoppingToken);
        }
        catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
        {
            _live = false;
            _logger.Log(
                _failing ? LogLevel.Information : LogLevel.Warning,
                ex,
                "Change feed unavailable, live views and session revocation fall back to polling.");
            _failing = true;
            await Task.Delay(_options.RetryDelay, _clock, stoppingToken);
        }
    }

    private async Task FollowAsync(CancellationToken stoppingToken)
    {
        var options = new ChangeStreamOptions { MaxAwaitTime = _options.AwaitTime };
        using var cursor = await _database.WatchAsync(Pipeline, options, stoppingToken);
        _live = true;
        _failing = false;
        _logger.LogInformation("Change feed opened.");
        Notify(listener => listener.OnFeedRestarted());
        try
        {
            while (HasDemand() && await cursor.MoveNextAsync(stoppingToken))
            {
                foreach (var change in cursor.Current)
                    Dispatch(change);
            }
        }
        finally
        {
            _live = false;
        }

        _logger.LogInformation("Change feed closed.");
    }

    private void Dispatch(ChangeStreamDocument<BsonDocument> change)
    {
        if (IdOf(change.DocumentKey?.GetValue("_id", BsonNull.Value)) is not { } id)
            return;

        switch (change.CollectionNamespace?.CollectionName)
        {
            case EventsCollection:
                Notify(listener => listener.OnEventChanged(id));
                break;
            case MongoEventPresenceRepository.CollectionName:
                var eventId = id.Split(PresenceIdSeparator)[0];
                Notify(listener => listener.OnPresenceChanged(eventId));
                break;
            case SessionsCollection when change.OperationType == ChangeStreamOperationType.Delete:
                _tickets.Revoke(id);
                break;
            case SessionsCollection when change.OperationType != ChangeStreamOperationType.Insert:
                _tickets.Remove(id);
                break;
        }
    }

    private static string? IdOf(BsonValue? key) => key switch
    {
        BsonObjectId objectId => objectId.Value.ToString(),
        BsonString text => text.Value,
        _ => null
    };

    private void Notify(Action<IStoreChangeListener> notify)
    {
        IStoreChangeListener[] listeners;
        lock (_gate)
            listeners = [.. _listeners];

        foreach (var listener in listeners)
        {
            try
            {
                notify(listener);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "A change feed listener failed.");
            }
        }
    }

    private bool HasDemand()
    {
        lock (_gate)
        {
            if (_listeners.Count > 0)
                return true;
        }

        return _tickets.MayHoldTickets;
    }

    private void Unlisten(IStoreChangeListener listener)
    {
        lock (_gate)
            _listeners.Remove(listener);
    }

    private sealed class Registration(MongoStoreChangeFeed feed, IStoreChangeListener listener) : IDisposable
    {
        private int _disposed;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) == 0)
                feed.Unlisten(listener);
        }
    }
}
