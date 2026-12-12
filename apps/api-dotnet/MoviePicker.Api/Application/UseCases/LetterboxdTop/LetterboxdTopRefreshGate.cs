namespace MoviePicker.Api.Application.UseCases.LetterboxdTop;

public sealed class LetterboxdTopRefreshGate
{
    private readonly SemaphoreSlim _running = new(1, 1);
    private DateTimeOffset? _lastAttempt;

    public bool TryEnter(DateTimeOffset now, TimeSpan window)
    {
        if (!_running.Wait(0))
            return false;
        if (_lastAttempt is { } last && now - last < window)
        {
            _running.Release();
            return false;
        }

        _lastAttempt = now;
        return true;
    }

    public void Leave() => _running.Release();
}
