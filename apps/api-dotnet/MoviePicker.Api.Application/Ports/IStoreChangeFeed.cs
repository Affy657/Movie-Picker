namespace MoviePicker.Api.Application.Ports;

public interface IStoreChangeFeed
{
    bool IsLive { get; }

    IDisposable Listen(IStoreChangeListener listener);
}

public interface IStoreChangeListener
{
    void OnEventChanged(string eventId);

    void OnPresenceChanged(string eventId);

    void OnFeedRestarted();
}
