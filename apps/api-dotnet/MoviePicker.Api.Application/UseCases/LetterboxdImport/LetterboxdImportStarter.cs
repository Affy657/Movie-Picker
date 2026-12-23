using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed class LetterboxdImportStarter
{
    public static readonly TimeSpan AbandonedAfter = TimeSpan.FromMinutes(30);

    private readonly ILetterboxdImportRepository _imports;
    private readonly ILetterboxdImportDispatcher _dispatcher;
    private readonly TimeProvider _clock;
    private readonly ILogger<LetterboxdImportStarter> _logger;

    public LetterboxdImportStarter(
        ILetterboxdImportRepository imports,
        ILetterboxdImportDispatcher dispatcher,
        TimeProvider clock,
        ILogger<LetterboxdImportStarter> logger)
    {
        _imports = imports;
        _dispatcher = dispatcher;
        _clock = clock;
        _logger = logger;
    }

    public static bool IsAbandoned(LetterboxdBackgroundImport import, DateTimeOffset now) =>
        import.IsActive && now - import.UpdatedAt >= AbandonedAfter;

    public async Task<LetterboxdBackgroundImport?> FindRunningAsync(
        string userId,
        LetterboxdImportKind kind,
        string? username,
        CancellationToken ct) =>
        await FindLastAsync(userId, kind, ct) is { IsActive: true } last
        && !IsAbandoned(last, _clock.GetUtcNow())
        && string.Equals(last.Username, username, StringComparison.OrdinalIgnoreCase)
            ? last
            : null;

    public async Task<LetterboxdBackgroundImport> StartAsync(LetterboxdBackgroundImport draft, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        if (await FindLastAsync(draft.UserId, draft.Kind, ct) is { } last)
            await _imports.RemoveAsync(last.Id, ct);

        var started = await _imports.AddAsync(
            draft with { Status = LetterboxdImportStatus.Running, StartedAt = now, UpdatedAt = now }, ct);
        if (started is null)
            return await FindLastAsync(draft.UserId, draft.Kind, ct) ?? throw Errors.LetterboxdSyncUnavailable();

        try
        {
            await _dispatcher.DispatchAsync(started.Id, started.Step, TimeSpan.Zero, ct);
            return started;
        }
        catch (HttpRequestException ex)
        {
            _logger.LogError(ex, "Letterboxd import {ImportId} could not be queued", started.Id);
            await _imports.RemoveAsync(started.Id, CancellationToken.None);
            throw Errors.LetterboxdSyncUnavailable();
        }
    }

    private async Task<LetterboxdBackgroundImport?> FindLastAsync(string userId, LetterboxdImportKind kind, CancellationToken ct) =>
        (await _imports.ListProgressByUserIdAsync(userId, ct)).FirstOrDefault(import => import.Kind == kind);
}
