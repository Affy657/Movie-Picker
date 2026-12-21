using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Tests.Builders;

public sealed class ScriptedStoreChangeFeed : IStoreChangeFeed
{
    private readonly Lock _gate = new();
    private readonly List<IStoreChangeListener> _listeners = [];

    public bool IsLive { get; set; }

    public int ListenerCount
    {
        get
        {
            lock (_gate)
                return _listeners.Count;
        }
    }

    public IDisposable Listen(IStoreChangeListener listener)
    {
        lock (_gate)
            _listeners.Add(listener);
        return new Registration(() =>
        {
            lock (_gate)
                _listeners.Remove(listener);
        });
    }

    public void EventChanged(string eventId) => Each(l => l.OnEventChanged(eventId));

    public void PresenceChanged(string eventId) => Each(l => l.OnPresenceChanged(eventId));

    public void Restarted() => Each(l => l.OnFeedRestarted());

    private void Each(Action<IStoreChangeListener> notify)
    {
        IStoreChangeListener[] listeners;
        lock (_gate)
            listeners = [.. _listeners];
        foreach (var listener in listeners)
            notify(listener);
    }

    private sealed class Registration(Action release) : IDisposable
    {
        public void Dispose() => release();
    }
}
