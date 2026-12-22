namespace MoviePicker.Api.Application.UseCases.LetterboxdTop;

public sealed class LetterboxdTopRefreshGate
{
    private int _running;
    private DateTimeOffset? _lastAttempt;

    public bool TryEnter(DateTimeOffset now, TimeSpan window)
    {
        if (Interlocked.CompareExchange(ref _running, 1, 0) != 0)
            return false;
        if (_lastAttempt is { } last && now - last < window)
        {
            Leave();
            return false;
        }

        _lastAttempt = now;
        return true;
    }

    public void Leave() => Volatile.Write(ref _running, 0);
}
