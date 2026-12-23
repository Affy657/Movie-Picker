using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public enum LetterboxdStepVerdict
{
    Settled,
    HeldByAnotherRun
}

public sealed record LetterboxdImportStepResult(LetterboxdStepVerdict Verdict);

public interface ILetterboxdImportStepRunner
{
    Task<LetterboxdStepVerdict> RunAsync(string importId, int step, CancellationToken ct = default);
}

public sealed class LetterboxdImportStepRunner : ILetterboxdImportStepRunner
{
    public const int BatchSize = 20;

    public static readonly TimeSpan ReadingLease = LetterboxdProfileReader.Budget + TimeSpan.FromMinutes(1);
    public static readonly TimeSpan BatchLease = TimeSpan.FromMinutes(2);
    public static readonly TimeSpan StepDuration = TimeSpan.FromSeconds(30);

    public static readonly IReadOnlyList<TimeSpan> RetryDelays =
        [TimeSpan.FromMinutes(1), TimeSpan.FromMinutes(5), TimeSpan.FromMinutes(15)];

    private readonly ILetterboxdImportRepository _imports;
    private readonly ILetterboxdImportDispatcher _dispatcher;
    private readonly IUserRepository _users;
    private readonly LetterboxdProfileReader _reader;
    private readonly LetterboxdImportBatch _batch;
    private readonly LetterboxdDepartures _departures;
    private readonly LetterboxdSyncJournal _journal;
    private readonly LetterboxdLinkedCounter _linkedCounter;
    private readonly TimeProvider _clock;
    private readonly ILogger<LetterboxdImportStepRunner> _logger;

    public LetterboxdImportStepRunner(
        ILetterboxdImportRepository imports,
        ILetterboxdImportDispatcher dispatcher,
        IUserRepository users,
        LetterboxdProfileReader reader,
        LetterboxdImportBatch batch,
        LetterboxdDepartures departures,
        LetterboxdSyncJournal journal,
        LetterboxdLinkedCounter linkedCounter,
        TimeProvider clock,
        ILogger<LetterboxdImportStepRunner> logger)
    {
        _imports = imports;
        _dispatcher = dispatcher;
        _users = users;
        _reader = reader;
        _batch = batch;
        _departures = departures;
        _journal = journal;
        _linkedCounter = linkedCounter;
        _clock = clock;
        _logger = logger;
    }

    public async Task<LetterboxdStepVerdict> RunAsync(string importId, int step, CancellationToken ct = default)
    {
        var startedAt = _clock.GetUtcNow();
        if (await _imports.ClaimStepAsync(importId, step, startedAt, startedAt + ReadingLease, ct) is not { } import)
            return await PassOnAsync(importId, step, ct);

        if (await OwnerAsync(import, ct) is not { } user)
        {
            await FinishAsync(import, LetterboxdImportStatus.Stopped, null, ct);
            return LetterboxdStepVerdict.Settled;
        }

        if (import.Phase == LetterboxdImportPhase.Reading)
            await ReadAsync(import, user, ct);
        else
            await ImportAsync(import, user, startedAt + StepDuration, ct);
        return LetterboxdStepVerdict.Settled;
    }

    private async Task<LetterboxdStepVerdict> PassOnAsync(string importId, int step, CancellationToken ct)
    {
        if (await _imports.GetProgressAsync(importId, ct) is not { IsActive: true } current)
            return LetterboxdStepVerdict.Settled;
        if (current.Step == step)
            return LetterboxdStepVerdict.HeldByAnotherRun;
        await DispatchAsync(current, ct);
        return LetterboxdStepVerdict.Settled;
    }

    private async Task<User?> OwnerAsync(LetterboxdBackgroundImport import, CancellationToken ct)
    {
        var user = await _users.GetByIdAsync(import.UserId, ct);
        return import.Kind == LetterboxdImportKind.Export || SameProfile(user, import) ? user : null;
    }

    private static bool SameProfile(User? user, LetterboxdBackgroundImport import) =>
        string.Equals(user?.LetterboxdUsername, import.Username, StringComparison.OrdinalIgnoreCase);

    private async Task ReadAsync(LetterboxdBackgroundImport import, User user, CancellationToken ct)
    {
        var reading = await _reader.ReadAsync(user, [.. import.Lists.Select(list => list.Target)], ct);
        if (reading.NothingRead)
        {
            if (reading.MayAnswerLater)
                await WaitOrGiveUpAsync(import, user, ct);
            else
                await FailAsync(import with { Lists = reading.Lists }, user, reading.Lists[0].Error!, ct);
            return;
        }

        var queued = import with
        {
            Phase = LetterboxdImportPhase.Importing,
            Films = reading.Films,
            Lists = reading.Lists,
            Total = reading.Films.Count,
            Attempts = 0
        };
        if (queued.Total == 0)
            await CompleteAsync(queued, user, ct);
        else
            await AdvanceAsync(queued, withQueue: true, ct);
    }

    private async Task ImportAsync(LetterboxdBackgroundImport import, User user, DateTimeOffset until, CancellationToken ct)
    {
        while (import.Done < import.Total)
        {
            var films = NextFilms(import);
            var resolutions = await _batch.ResolveAsync(films, acceptUnavailableTitles: import.Attempts > 0, ct);
            if (resolutions is null)
            {
                await WaitOrGiveUpAsync(import, user, ct);
                return;
            }

            if (await OwnerAsync(import, ct) is null)
            {
                await FinishAsync(import, LetterboxdImportStatus.Stopped, null, ct);
                return;
            }

            var written = await _batch.WriteAsync(import.UserId, import.Kind, films, resolutions, ct);
            if (await RecordAsync(import, films.Count, written, ct) is not { } recorded)
                return;

            import = recorded;
            if (_clock.GetUtcNow() >= until && import.Done < import.Total)
            {
                await AdvanceAsync(import, withQueue: false, ct);
                return;
            }
        }

        await CompleteAsync(import, user, ct);
    }

    private static List<LetterboxdQueuedFilm> NextFilms(LetterboxdBackgroundImport import)
    {
        var target = import.Films[import.Done].Target;
        return import.Films.Skip(import.Done).Take(BatchSize).TakeWhile(film => film.Target == target).ToList();
    }

    private async Task<LetterboxdBackgroundImport?> RecordAsync(
        LetterboxdBackgroundImport import,
        int processed,
        LetterboxdBatchResult batch,
        CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        var recorded = import with
        {
            Status = LetterboxdImportStatus.Running,
            Done = import.Done + processed,
            Lists = LetterboxdListTallies.Add(import.Lists, batch),
            Attempts = 0,
            NextAttemptAt = null,
            LeaseUntil = now + BatchLease,
            UpdatedAt = now
        };
        return await _imports.SaveProgressAsync(recorded, import.LeaseUntil!.Value, ct) ? recorded : null;
    }

    private async Task WaitOrGiveUpAsync(LetterboxdBackgroundImport import, User user, CancellationToken ct)
    {
        if (import.Attempts >= RetryDelays.Count)
        {
            await FailAsync(import, user, ErrorCodes.LetterboxdSyncUnavailable, ct);
            return;
        }

        var delay = RetryDelays[import.Attempts];
        _logger.LogInformation("Letterboxd import {ImportId} waits {Delay} before its next attempt", import.Id, delay);
        await AdvanceAsync(
            import with
            {
                Status = LetterboxdImportStatus.Waiting,
                Attempts = import.Attempts + 1,
                NextAttemptAt = _clock.GetUtcNow() + delay
            },
            withQueue: false,
            ct);
    }

    private async Task AdvanceAsync(LetterboxdBackgroundImport import, bool withQueue, CancellationToken ct)
    {
        var next = import with { Step = import.Step + 1, LeaseUntil = null, UpdatedAt = _clock.GetUtcNow() };
        var heldLease = import.LeaseUntil!.Value;
        var saved = withQueue
            ? await _imports.SaveQueueAsync(next, heldLease, ct)
            : await _imports.SaveProgressAsync(next, heldLease, ct);
        if (saved)
            await DispatchAsync(next, ct);
    }

    private Task DispatchAsync(LetterboxdBackgroundImport import, CancellationToken ct)
    {
        var delay = import.NextAttemptAt is { } at ? at - _clock.GetUtcNow() : TimeSpan.Zero;
        return _dispatcher.DispatchAsync(import.Id, import.Step, delay > TimeSpan.Zero ? delay : TimeSpan.Zero, ct);
    }

    private async Task CompleteAsync(LetterboxdBackgroundImport import, User user, CancellationToken ct)
    {
        var lists = new List<LetterboxdListTally>();
        foreach (var list in import.Lists)
            lists.Add(await _departures.RemoveAsync(import.UserId, list, ct));
        var completed = import with { Lists = lists };
        if (import.Kind == LetterboxdImportKind.Sync)
            await RecordSyncAsync(completed, user, LetterboxdListTallies.OutcomeOf(lists), ct);
        else
            await _linkedCounter.RefreshAsync(import.UserId, ct);
        await FinishAsync(completed, LetterboxdImportStatus.Succeeded, null, ct);
    }

    private async Task FailAsync(LetterboxdBackgroundImport import, User user, string error, CancellationToken ct)
    {
        if (import.Kind == LetterboxdImportKind.Sync)
            await RecordSyncAsync(import, user, LetterboxdWatchlistSynchronizer.Failed(error), ct);
        else
            await _linkedCounter.RefreshAsync(import.UserId, ct);
        await FinishAsync(import, LetterboxdImportStatus.Failed, error, ct);
    }

    private Task RecordSyncAsync(LetterboxdBackgroundImport import, User user, LetterboxdSyncOutcome outcome, CancellationToken ct) =>
        _journal.RecordAsync(
            user,
            outcome,
            [.. import.Lists.Where(list => list.Requested).Select(list => list.Target)],
            force: !import.Automatic,
            import.StartedAt,
            ct);

    private Task<bool> FinishAsync(LetterboxdBackgroundImport import, LetterboxdImportStatus status, string? error, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        return _imports.SaveQueueAsync(
            import with
            {
                Status = status,
                Error = error,
                Films = [],
                LeaseUntil = null,
                NextAttemptAt = null,
                UpdatedAt = now,
                FinishedAt = now
            },
            import.LeaseUntil!.Value,
            ct);
    }
}
