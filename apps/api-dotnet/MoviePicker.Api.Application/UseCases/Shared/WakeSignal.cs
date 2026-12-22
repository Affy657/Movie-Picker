namespace MoviePicker.Api.Application.UseCases.Shared;

public sealed class WakeSignal
{
    private TaskCompletionSource _pending = NewPending();

    public void Wake() => Volatile.Read(ref _pending).TrySetResult();

    public async Task WaitAsync(TimeSpan atMost, TimeProvider clock, CancellationToken ct)
    {
        var pending = Volatile.Read(ref _pending);
        await pending.Task.WaitAsync(atMost, clock, ct).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
        ct.ThrowIfCancellationRequested();
        if (pending.Task.IsCompleted)
            Interlocked.CompareExchange(ref _pending, NewPending(), pending);
    }

    private static TaskCompletionSource NewPending() =>
        new(TaskCreationOptions.RunContinuationsAsynchronously);
}
