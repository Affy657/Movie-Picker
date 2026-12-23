using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed class SyncLetterboxdWatchlistHandler : ISyncLetterboxdWatchlistHandler
{
    private readonly IUserRepository _users;
    private readonly LetterboxdSyncAdmission _admission;
    private readonly LetterboxdWatchlistSynchronizer _synchronizer;
    private readonly LetterboxdSyncJournal _journal;

    public SyncLetterboxdWatchlistHandler(
        IUserRepository users,
        LetterboxdSyncAdmission admission,
        LetterboxdWatchlistSynchronizer synchronizer,
        LetterboxdSyncJournal journal)
    {
        _users = users;
        _admission = admission;
        _synchronizer = synchronizer;
        _journal = journal;
    }

    public async Task<LetterboxdSyncResponse> HandleAsync(
        string userId,
        bool force,
        CancellationToken ct = default)
    {
        var user = await _users.GetByIdAsync(userId, ct)
            ?? throw Errors.UserNotFound();
        if (await _admission.AdmitAsync(user, force, ct) is not { } admitted)
            return Skipped();

        var outcome = await SyncRecordingFailuresAsync(user, admitted.Lists, admitted.At, ct);
        await _journal.RecordAsync(user, outcome, admitted.Lists, force, admitted.At, ct);
        if (outcome.Succeeded)
            return Report(user, outcome, admitted.At);
        if (!force)
            return Skipped();
        throw SyncFailure(outcome.Error);
    }

    private static LetterboxdSyncResponse Report(User user, LetterboxdSyncOutcome outcome, DateTimeOffset syncedAt)
    {
        var watchlist = outcome.Of(LetterboxdImportTarget.Watchlist);
        var watched = outcome.Of(LetterboxdImportTarget.Watched);
        return new LetterboxdSyncResponse
        {
            Skipped = false,
            Error = outcome.Error,
            Lists = outcome.Lists.Select(list => ReportOf(user, list, syncedAt)).ToList(),
            Added = watchlist.Added,
            Removed = watchlist.Removed,
            UnmatchedTitles = watchlist.UnmatchedTitles,
            PendingChoices = watchlist.PendingChoices,
            TotalOnLetterboxd = watchlist.TotalOnLetterboxd,
            TotalTruncated = watchlist.TotalTruncated,
            WatchedAdded = watched.Added,
            WatchedRemoved = watched.Removed,
            WatchedUnmatchedTitles = watched.UnmatchedTitles,
            WatchedPendingChoices = watched.PendingChoices,
            WatchedTotalOnLetterboxd = watched.TotalOnLetterboxd,
            WatchedTotalTruncated = watched.TotalTruncated
        };
    }

    private static LetterboxdListSyncResponse ReportOf(User user, LetterboxdListOutcome list, DateTimeOffset syncedAt)
    {
        var stored = list.Synced ? new LetterboxdListSync(syncedAt, list.Error) : LetterboxdListStatus.Of(user, list.Target);
        return new LetterboxdListSyncResponse
        {
            Target = list.Target,
            Added = list.Added,
            Removed = list.Removed,
            UnmatchedTitles = list.UnmatchedTitles,
            PendingChoices = list.PendingChoices,
            TotalOnLetterboxd = list.TotalOnLetterboxd,
            TotalTruncated = list.TotalTruncated,
            Incomplete = list.Incomplete,
            LastSyncAt = stored?.At,
            Error = stored?.Error
        };
    }

    private static MoviePickerException SyncFailure(string? error) =>
        error == ErrorCodes.LetterboxdSyncUnavailable
            ? Errors.LetterboxdSyncUnavailable()
            : Errors.LetterboxdSyncFailed(error);

    private async Task<LetterboxdSyncOutcome> SyncRecordingFailuresAsync(
        User user,
        IReadOnlyList<LetterboxdImportTarget> due,
        DateTimeOffset startedAt,
        CancellationToken ct)
    {
        try
        {
            return await _synchronizer.SyncAsync(user, due, ct);
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            return LetterboxdWatchlistSynchronizer.Failed(ErrorCodes.LetterboxdSyncUnavailable);
        }
        catch
        {
            await _journal.StampAsync(user, startedAt, due, _ => ErrorCodes.LetterboxdSyncFailed, CancellationToken.None);
            throw;
        }
    }

    private static LetterboxdSyncResponse Skipped() => new() { Skipped = true };
}
