using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.EventLive;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.EventLive;

public sealed class EventLiveHubChangeFeedTests : IAsyncDisposable
{
    private const string EventId = "evt-feed";
    private const string Slug = "soiree-feed";
    private static readonly TimeSpan SignalTimeout = TimeSpan.FromSeconds(5);
    private static readonly TimeSpan Quiet = TimeSpan.FromMilliseconds(250);

    private readonly ScriptedStoreChangeFeed _feed = new() { IsLive = true };
    private readonly Mock<IEventRepository> _events = new();
    private readonly Mock<IEventPresenceRepository> _presence = new();
    private readonly ServiceProvider _services;
    private Event _event = new EventEntityBuilder().WithId(EventId).WithSlug(Slug).Build();
    private PresenceSnapshot _snapshot = new([], null);
    private int _eventReads;
    private int _presenceReads;

    public EventLiveHubChangeFeedTests()
    {
        _events
            .Setup(r => r.GetBySlugAsync(Slug, It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                Interlocked.Increment(ref _eventReads);
                return Volatile.Read(ref _event);
            });
        _presence
            .Setup(r => r.ReadActiveAsync(EventId, It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() =>
            {
                Interlocked.Increment(ref _presenceReads);
                return Volatile.Read(ref _snapshot);
            });

        var services = new ServiceCollection();
        services.AddSingleton(_events.Object);
        services.AddSingleton(_presence.Object);
        _services = services.BuildServiceProvider();
    }

    public ValueTask DisposeAsync() => _services.DisposeAsync();

    private EventLiveHub CreateHub(EventLiveOptions? options = null) => new(
        _services.GetRequiredService<IServiceScopeFactory>(),
        TimeProvider.System,
        _feed,
        Options.Create(options ?? new EventLiveOptions { PollInterval = TimeSpan.FromMilliseconds(20) }),
        NullLogger<EventLiveHub>.Instance);

    private static async Task<T> NextAsync<T>(EventLiveSubscription subscription) where T : IEventLiveSignal
    {
        using var timeout = new CancellationTokenSource(SignalTimeout);
        while (true)
        {
            if (await subscription.Signals.ReadAsync(timeout.Token) is T typed)
                return typed;
        }
    }

    private static async Task<bool> ReceivesAsync<T>(EventLiveSubscription subscription, TimeSpan within) where T : IEventLiveSignal
    {
        using var timeout = new CancellationTokenSource(within);
        try
        {
            while (true)
            {
                if (await subscription.Signals.ReadAsync(timeout.Token) is T)
                    return true;
            }
        }
        catch (OperationCanceledException)
        {
            return false;
        }
    }

    private void Write(long writeSeq) => Volatile.Write(ref _event, _event with { WriteSeq = writeSeq });

    [Fact]
    public async Task LiveFeed_WhenNothingChanges_ReadsTheStoreOnlyOnce()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        await Task.Delay(Quiet);

        Assert.Equal(1, Volatile.Read(ref _eventReads));
        Assert.Equal(1, Volatile.Read(ref _presenceReads));
    }

    [Fact]
    public async Task LiveFeed_EventChange_RereadsTheEventAndSignalsChanged()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        Write(7);
        _feed.EventChanged(EventId);

        var changed = await NextAsync<EventChangedSignal>(subscription);
        Assert.StartsWith("7.", changed.Stamp);
        Assert.Equal(1, Volatile.Read(ref _presenceReads));
    }

    [Fact]
    public async Task LiveFeed_ChangeToAnotherEvent_ReadsNothing()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        _feed.EventChanged("evt-other");
        _feed.PresenceChanged("evt-other");

        Assert.False(await ReceivesAsync<EventChangedSignal>(subscription, Quiet));
        Assert.Equal(1, Volatile.Read(ref _eventReads));
        Assert.Equal(1, Volatile.Read(ref _presenceReads));
    }

    [Fact]
    public async Task LiveFeed_PresenceChange_RereadsOnlyThePresence()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        Volatile.Write(ref _snapshot, new PresenceSnapshot([new ParticipantPresence("p-alice", Proposing: true)], null));
        _feed.PresenceChanged(EventId);

        var presence = await NextAsync<EventPresenceSignal>(subscription);
        Assert.True(Assert.Single(presence.Participants).Proposing);
        Assert.Equal(1, Volatile.Read(ref _eventReads));
    }

    [Fact]
    public async Task LiveFeed_WhenAPresenceLapses_RereadsThePresenceWithoutAnyChange()
    {
        Volatile.Write(ref _snapshot, new PresenceSnapshot(
            [new ParticipantPresence("p-alice", Proposing: false)],
            DateTimeOffset.UtcNow.AddMilliseconds(150)));
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        Volatile.Write(ref _snapshot, new PresenceSnapshot([], null));

        var presence = await NextAsync<EventPresenceSignal>(subscription);
        Assert.Empty(presence.Participants);
    }

    [Fact]
    public async Task LiveFeed_Restarted_RereadsEverythingItMayHaveMissed()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        Write(9);
        _feed.Restarted();

        var changed = await NextAsync<EventChangedSignal>(subscription);
        Assert.StartsWith("9.", changed.Stamp);
        Assert.Equal(2, Volatile.Read(ref _presenceReads));
    }

    [Fact]
    public async Task LiveFeed_WhenItDrops_FallsBackToReadingEveryInterval()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        _feed.IsLive = false;
        Write(11);

        var changed = await NextAsync<EventChangedSignal>(subscription);
        Assert.StartsWith("11.", changed.Stamp);
    }

    [Fact]
    public async Task LiveFeed_StillRereadsAfterTheSafetyInterval()
    {
        using var subscription = CreateHub(new EventLiveOptions
        {
            PollInterval = TimeSpan.FromMilliseconds(20),
            LiveRefreshInterval = TimeSpan.FromMilliseconds(150)
        }).Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        Write(13);

        var changed = await NextAsync<EventChangedSignal>(subscription);
        Assert.StartsWith("13.", changed.Stamp);
    }

    [Fact]
    public async Task LiveFeed_EventDeleted_SignalsChangedOnceAndStopsReadingPresence()
    {
        using var subscription = CreateHub().Subscribe(EventId, Slug);
        await NextAsync<EventPresenceSignal>(subscription);

        Volatile.Write(ref _event, null!);
        _feed.EventChanged(EventId);

        await NextAsync<EventChangedSignal>(subscription);
        _feed.PresenceChanged(EventId);
        Assert.False(await ReceivesAsync<EventChangedSignal>(subscription, Quiet));
        Assert.Equal(1, Volatile.Read(ref _presenceReads));
    }

    [Fact]
    public void Listen_HeldOnlyWhileAnEventIsWatched()
    {
        var hub = CreateHub();
        Assert.Equal(0, _feed.ListenerCount);

        var first = hub.Subscribe(EventId, Slug);
        var second = hub.Subscribe(EventId, Slug);
        Assert.Equal(1, _feed.ListenerCount);

        first.Dispose();
        Assert.Equal(1, _feed.ListenerCount);
        second.Dispose();
        Assert.Equal(0, _feed.ListenerCount);
    }
}
