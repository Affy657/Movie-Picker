using System.Diagnostics.CodeAnalysis;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.UseCases.EventLive;

namespace MoviePicker.Api.Infrastructure.Web;

public interface IEventStreamLease : IDisposable
{
    bool IsReplaced { get; }
}

public sealed class EventStreamGate
{
    private const int MinTabLength = 8;
    private const int MaxTabLength = 64;

    private readonly EventLiveOptions _options;
    private readonly Lock _gate = new();
    private readonly Dictionary<string, List<Lease>> _openByClient = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Lease> _openByTab = new(StringComparer.Ordinal);
    private int _open;

    public EventStreamGate(IOptions<EventLiveOptions> options)
    {
        _options = options.Value;
    }

    public bool TryEnter(HttpContext context, string? tab, [NotNullWhen(true)] out IEventStreamLease? lease)
    {
        var hasAccount = context.User.TryGetUserId(out var userId);
        var (client, cap) = hasAccount
            ? ("account:" + userId, _options.MaxStreamsPerAccount)
            : ("address:" + ClientIpPartitionKey.Get(context), _options.MaxAnonymousStreamsPerAddress);
        var tabKey = IsWellFormedTab(tab) ? client + "|" + tab : null;

        lock (_gate)
        {
            if (tabKey is not null && _openByTab.TryGetValue(tabKey, out var previous))
                Replace(previous);
            if (hasAccount && OpenFor(client) >= cap && _openByClient.TryGetValue(client, out var mine)
                && mine.Find(static held => held.MarkReplaced()) is { } oldest)
                ReleaseSlot(oldest);

            if (_open >= _options.MaxStreamsPerInstance || OpenFor(client) >= cap)
            {
                lease = null;
                return false;
            }

            var entered = new Lease(this, client, tabKey);
            TakeSlot(entered);
            lease = entered;
            return true;
        }
    }

    private static bool IsWellFormedTab([NotNullWhen(true)] string? tab) =>
        tab is { Length: >= MinTabLength and <= MaxTabLength }
        && tab.All(c => char.IsAsciiLetterOrDigit(c) || c == '-');

    private int OpenFor(string client) => _openByClient.TryGetValue(client, out var leases) ? leases.Count : 0;

    private void Replace(Lease lease)
    {
        if (lease.MarkReplaced())
            ReleaseSlot(lease);
    }

    private void Leave(Lease lease)
    {
        lock (_gate)
            ReleaseSlot(lease);
    }

    private void TakeSlot(Lease lease)
    {
        _open += 1;
        if (!_openByClient.TryGetValue(lease.Client, out var leases))
            _openByClient[lease.Client] = leases = [];
        leases.Add(lease);
        if (lease.TabKey is { } tabKey)
            _openByTab[tabKey] = lease;
    }

    private void ReleaseSlot(Lease lease)
    {
        _open -= 1;
        if (_openByClient.TryGetValue(lease.Client, out var leases) && leases.Remove(lease) && leases.Count == 0)
            _openByClient.Remove(lease.Client);
        if (lease.TabKey is { } tabKey
            && _openByTab.TryGetValue(tabKey, out var current)
            && ReferenceEquals(current, lease))
            _openByTab.Remove(tabKey);
    }

    private sealed class Lease(EventStreamGate gate, string client, string? tabKey) : IEventStreamLease
    {
        private int _released;
        private volatile bool _replaced;

        public string Client => client;

        public string? TabKey => tabKey;

        public bool IsReplaced => _replaced;

        public bool MarkReplaced()
        {
            _replaced = true;
            return Interlocked.Exchange(ref _released, 1) == 0;
        }

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _released, 1) == 0)
                gate.Leave(this);
        }
    }
}
