using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public sealed class InProcessLetterboxdImportDispatcher(
    IServiceScopeFactory scopes,
    IHostApplicationLifetime lifetime,
    TimeProvider clock,
    ILogger<InProcessLetterboxdImportDispatcher> logger) : ILetterboxdImportDispatcher
{
    public Task DispatchAsync(string importId, int step, TimeSpan delay, CancellationToken ct = default)
    {
        _ = Task.Run(() => RunAsync(importId, step, delay, lifetime.ApplicationStopping), CancellationToken.None);
        return Task.CompletedTask;
    }

    private async Task RunAsync(string importId, int step, TimeSpan delay, CancellationToken stopping)
    {
        try
        {
            await Task.Delay(delay, clock, stopping);
            await using var scope = scopes.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<ILetterboxdImportStepRunner>().RunAsync(importId, step, stopping);
        }
        catch (OperationCanceledException ex) when (stopping.IsCancellationRequested)
        {
            logger.LogDebug(ex, "Letterboxd import {ImportId} interrupted by the shutdown at step {Step}", importId, step);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Letterboxd import {ImportId} failed at step {Step}", importId, step);
        }
    }
}
