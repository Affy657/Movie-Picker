using System.Threading.Channels;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.EventLive;

public sealed class EventLiveHub : IEventLiveFeed, IStoreChangeListener
{
    private const string GoneStamp = "gone";
    private const int SubscriberBacklog = 32;
    private static readonly PresenceSnapshot NobodyPresent = new([], null);

    private readonly IServiceScopeFactory _scopes;
    private readonly TimeProvider _clock;
    private readonly IStoreChangeFeed _changes;
    private readonly EventLiveOptions _options;
    private readonly ILogger<EventLiveHub> _logger;
    private readonly Lock _gate = new();
    private readonly Dictionary<string, EventWatch> _watches = new(StringComparer.Ordinal);
    private IDisposable? _listening;

    public EventLiveHub(
        IServiceScopeFactory scopes,
        TimeProvider clock,
        IStoreChangeFeed changes,
        IOptions<EventLiveOptions> options,
        ILogger<EventLiveHub> logger)
    {
        _scopes = scopes;
        _clock = clock;
        _changes = changes;
        _options = options.Value;
        _logger = logger;
    }

    public EventLiveSubscription Subscribe(string eventId, string slug)
    {
        var channel = Channel.CreateBounded<IEventLiveSignal>(new BoundedChannelOptions(SubscriberBacklog)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true,
            SingleWriter = false
        });

        lock (_gate)
        {
            if (!_watches.TryGetValue(eventId, out var watch))
            {
                watch = new EventWatch(eventId, slug);
                _watches[eventId] = watch;
                _listening ??= _changes.Listen(this);
                _ = Task.Run(() => WatchAsync(watch));
            }

            watch.Subscribers.Add(channel);
            if (watch.LastPresence is { } presence)
                channel.Writer.TryWrite(new EventPresenceSignal(presence));
        }

        return new EventLiveSubscription(channel.Reader, () => Release(eventId, channel));
    }

    public void OnEventChanged(string eventId) => Mark(eventId, watch => watch.EventDirty = true);

    public void OnPresenceChanged(string eventId) => Mark(eventId, watch => watch.PresenceDirty = true);

    public void OnFeedRestarted()
    {
        lock (_gate)
        {
            foreach (var watch in _watches.Values)
                MarkAll(watch);
        }
    }

    private void Mark(string eventId, Action<EventWatch> mark)
    {
        lock (_gate)
        {
            if (!_watches.TryGetValue(eventId, out var watch))
                return;
            mark(watch);
            watch.Wake.Wake();
        }
    }

    private static void MarkAll(EventWatch watch)
    {
        watch.EventDirty = true;
        watch.PresenceDirty = true;
        watch.Wake.Wake();
    }

    private void Release(string eventId, Channel<IEventLiveSignal> channel)
    {
        lock (_gate)
        {
            if (_watches.TryGetValue(eventId, out var watch)
                && watch.Subscribers.Remove(channel)
                && watch.Subscribers.Count == 0)
            {
                _watches.Remove(eventId);
                watch.Stop.Cancel();
                if (_watches.Count == 0)
                {
                    _listening?.Dispose();
                    _listening = null;
                }
            }
        }

        channel.Writer.TryComplete();
    }

    private async Task WatchAsync(EventWatch watch)
    {
        var stop = watch.Stop.Token;
        try
        {
            while (!stop.IsCancellationRequested)
            {
                await RefreshAsync(watch, stop);
                await watch.Wake.WaitAsync(_options.PollInterval, _clock, stop);
            }
        }
        catch (OperationCanceledException ex) when (stop.IsCancellationRequested)
        {
            _logger.LogDebug(ex, "Live feed of event {EventId} stopped.", watch.EventId);
        }
    }

    private async Task RefreshAsync(EventWatch watch, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        var reads = PlanReads(watch, now);
        try
        {
            if (reads.Event || reads.Presence)
                await ReadAsync(watch, reads, now, ct);

            Publish(
                watch,
                watch.Event is null ? GoneStamp : Stamp(watch.Event, now),
                watch.Event is null ? [] : watch.Presence.Participants);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            lock (_gate)
            {
                watch.EventDirty = true;
                watch.PresenceDirty = true;
            }
            _logger.LogWarning(ex, "Live feed poll failed for event {EventId}.", watch.EventId);
        }
    }

    private (bool Event, bool Presence) PlanReads(EventWatch watch, DateTimeOffset now)
    {
        var mustReread = !_changes.IsLive
            || watch.ReadAt is null
            || now - watch.ReadAt >= _options.LiveRefreshInterval;

        lock (_gate)
        {
            var reads = (
                Event: mustReread || watch.EventDirty,
                Presence: mustReread || watch.PresenceDirty || watch.Presence.ChangesAt <= now);
            watch.EventDirty = false;
            watch.PresenceDirty = false;
            return reads;
        }
    }

    private async Task ReadAsync(EventWatch watch, (bool Event, bool Presence) reads, DateTimeOffset now, CancellationToken ct)
    {
        using var scope = _scopes.CreateScope();
        if (reads.Event)
        {
            watch.Event = await scope.ServiceProvider.GetRequiredService<IEventRepository>().GetBySlugAsync(watch.Slug, ct);
            watch.ReadAt = now;
        }

        if (watch.Event is null)
            watch.Presence = NobodyPresent;
        else if (reads.Presence)
            watch.Presence = await scope.ServiceProvider.GetRequiredService<IEventPresenceRepository>().ReadActiveAsync(watch.EventId, now, ct);
    }

    private void Publish(EventWatch watch, string stamp, IReadOnlyList<ParticipantPresence> presence)
    {
        var signals = new List<IEventLiveSignal>(2);
        var presenceKey = PresenceKey(presence);

        lock (_gate)
        {
            if (watch.LastStamp is not null && watch.LastStamp != stamp)
                signals.Add(new EventChangedSignal(stamp));
            watch.LastStamp = stamp;

            if (watch.LastPresenceKey != presenceKey)
            {
                watch.LastPresenceKey = presenceKey;
                watch.LastPresence = presence;
                signals.Add(new EventPresenceSignal(presence));
            }

            foreach (var subscriber in watch.Subscribers)
            {
                foreach (var signal in signals)
                    subscriber.Writer.TryWrite(signal);
            }
        }
    }

    private static string Stamp(Event evt, DateTimeOffset now) =>
        $"{evt.WriteSeq}.{evt.Version}.{evt.Lifecycle(now)}.{(evt.IsRatingOpen(now) ? "rating" : "closed")}";

    private static string PresenceKey(IReadOnlyList<ParticipantPresence> presence) =>
        string.Join(
            ',',
            presence
                .OrderBy(p => p.ParticipantId, StringComparer.Ordinal)
                .Select(p => p.Proposing ? p.ParticipantId + "+" : p.ParticipantId));

    private sealed class EventWatch(string eventId, string slug)
    {
        public string EventId { get; } = eventId;
        public string Slug { get; } = slug;
        public List<Channel<IEventLiveSignal>> Subscribers { get; } = [];
        public CancellationTokenSource Stop { get; } = new();
        public WakeSignal Wake { get; } = new();
        public bool EventDirty { get; set; }
        public bool PresenceDirty { get; set; }
        public Event? Event { get; set; }
        public PresenceSnapshot Presence { get; set; } = NobodyPresent;
        public DateTimeOffset? ReadAt { get; set; }
        public string? LastStamp { get; set; }
        public string? LastPresenceKey { get; set; }
        public IReadOnlyList<ParticipantPresence>? LastPresence { get; set; }
    }
}
