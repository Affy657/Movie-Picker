using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed record LetterboxdListOutcome(
    LetterboxdImportTarget Target,
    int Added,
    int Removed,
    IReadOnlyList<string> UnmatchedTitles,
    IReadOnlyList<LetterboxdImportRowResponse> PendingChoices,
    int TotalOnLetterboxd,
    int TotalTruncated)
{
    public string? Error { get; init; }

    public bool Synced { get; init; } = true;

    public bool Incomplete => Error is not null;

    public static LetterboxdListOutcome Nothing(LetterboxdImportTarget target) => new(target, 0, 0, [], [], 0, 0);

    public static LetterboxdListOutcome Unread(LetterboxdImportTarget target, string error) =>
        Nothing(target) with { Error = error };
}

public sealed record LetterboxdSyncOutcome(bool Succeeded, string? Error, IReadOnlyList<LetterboxdListOutcome> Lists)
{
    public LetterboxdListOutcome Of(LetterboxdImportTarget target) =>
        Lists.FirstOrDefault(list => list.Target == target) ?? LetterboxdListOutcome.Nothing(target);
}

public sealed class LetterboxdWatchlistSynchronizer
{
    private readonly IWatchlistRepository _watchlist;
    private readonly ILetterboxdWatchlistClient _letterboxd;
    private readonly LetterboxdTitleResolver _resolver;
    private readonly LetterboxdWatchlistWriter _writer;
    private readonly LetterboxdWatchedSynchronizer _watched;
    private readonly LetterboxdSyncBudget _budget;
    private readonly ILogger<LetterboxdWatchlistSynchronizer> _logger;

    public LetterboxdWatchlistSynchronizer(
        IWatchlistRepository watchlist,
        ILetterboxdWatchlistClient letterboxd,
        ITmdbMovieSearch tmdb,
        LetterboxdWatchlistWriter writer,
        LetterboxdWatchedSynchronizer watched,
        LetterboxdSyncBudget budget,
        ILogger<LetterboxdWatchlistSynchronizer> logger)
    {
        _watchlist = watchlist;
        _letterboxd = letterboxd;
        _resolver = new LetterboxdTitleResolver(tmdb);
        _writer = writer;
        _watched = watched;
        _budget = budget;
        _logger = logger;
    }

    public async Task<LetterboxdSyncOutcome> SyncAsync(
        User user,
        IReadOnlyCollection<LetterboxdImportTarget>? lists = null,
        CancellationToken ct = default)
    {
        var due = lists ?? LetterboxdListStatus.EnabledListsOf(user);
        var syncWatchlist = due.Contains(LetterboxdImportTarget.Watchlist);
        var syncWatched = due.Contains(LetterboxdImportTarget.Watched);
        var username = user.LetterboxdUsername ?? string.Empty;
        using var syncBudget = CancellationTokenSource.CreateLinkedTokenSource(ct);
        syncBudget.CancelAfter(_budget.Total);
        var watchlistShare = syncWatched ? _budget.FirstList : _budget.Total;

        var watchlist = syncWatchlist
            ? await SyncWatchlistAsync(user, username, watchlistShare, syncBudget.Token, ct)
            : null;
        var watched = syncWatched
            ? await SyncWatchedFilmsAsync(user, username, WatchlistSeenBy(user, watchlist), syncBudget.Token, ct)
            : null;

        var outcomes = ListsOf(syncWatchlist, syncWatched, watchlist?.Outcome, watched);
        var error = outcomes.Select(list => list.Error).FirstOrDefault(listError => listError is not null);
        var nothingRead = outcomes.Count > 0 && outcomes.TrueForAll(list => list.Incomplete);
        return new LetterboxdSyncOutcome(!nothingRead, error, outcomes);
    }

    public static LetterboxdSyncOutcome Failed(string error) => new(false, error, []);

    private static LetterboxdFilmsSnapshot? WatchlistSeenBy(User user, WatchlistPass? pass)
    {
        if (pass is not null)
            return pass.Snapshot;
        return user.LetterboxdSyncWatchlist ? LetterboxdFilmsSnapshot.Failed() : null;
    }

    private static List<LetterboxdListOutcome> ListsOf(
        bool syncWatchlist,
        bool syncWatched,
        LetterboxdListOutcome? watchlist,
        LetterboxdWatchedOutcome? watched)
    {
        var lists = new List<LetterboxdListOutcome>();
        var removedFromWatchlist = watched?.RemovedFromWatchlist ?? 0;
        if (syncWatchlist)
        {
            var toWatch = watchlist ?? Unread(LetterboxdImportTarget.Watchlist);
            lists.Add(toWatch with { Removed = toWatch.Removed + removedFromWatchlist });
        }
        else if (removedFromWatchlist > 0)
        {
            lists.Add(LetterboxdListOutcome.Nothing(LetterboxdImportTarget.Watchlist) with
            {
                Removed = removedFromWatchlist,
                Synced = false
            });
        }

        if (syncWatched)
            lists.Add(watched?.ToListOutcome() ?? Unread(LetterboxdImportTarget.Watched));
        return lists;
    }

    private static LetterboxdListOutcome Unread(LetterboxdImportTarget target) =>
        LetterboxdListOutcome.Unread(target, LetterboxdListStatus.UnreadError(target));

    private async Task<WatchlistPass> SyncWatchlistAsync(
        User user,
        string username,
        TimeSpan share,
        CancellationToken syncBudget,
        CancellationToken ct)
    {
        using var listBudget = CancellationTokenSource.CreateLinkedTokenSource(syncBudget);
        listBudget.CancelAfter(share);
        var snapshot = LetterboxdFilmsSnapshot.Failed();
        try
        {
            snapshot = await ReadAsync(_letterboxd.GetWatchlistAsync, "watchlist", username, listBudget.Token);
            return new WatchlistPass(
                snapshot,
                snapshot.IsComplete ? await ApplyWatchlistAsync(user, snapshot, listBudget.Token) : null);
        }
        catch (OperationCanceledException) when (listBudget.IsCancellationRequested && !ct.IsCancellationRequested)
        {
            LogOutOfBudget("watchlist", username, share);
            return new WatchlistPass(snapshot, null);
        }
    }

    private async Task<LetterboxdWatchedOutcome?> SyncWatchedFilmsAsync(
        User user,
        string username,
        LetterboxdFilmsSnapshot? watchlist,
        CancellationToken syncBudget,
        CancellationToken ct)
    {
        try
        {
            var snapshot = await ReadAsync(_letterboxd.GetWatchedFilmsAsync, "watched films", username, syncBudget);
            if (!snapshot.IsComplete)
                return null;

            var stillToWatch = await StillToWatchOnLetterboxdAsync(user.Id, watchlist, syncBudget);
            return await _watched.ApplyAsync(
                user.Id,
                snapshot,
                stillToWatch,
                LetterboxdPendingChoiceKey.WatchedSlugsOf(user.LetterboxdPendingChoiceKeys),
                syncBudget);
        }
        catch (OperationCanceledException) when (syncBudget.IsCancellationRequested && !ct.IsCancellationRequested)
        {
            LogOutOfBudget("watched films", username, _budget.Total);
            return null;
        }
    }

    private void LogOutOfBudget(string list, string username, TimeSpan budget) =>
        _logger.LogWarning(
            "Letterboxd {List} of {Username} not synced within its {Budget} budget: what was added stays, nothing removed",
            list,
            username,
            budget);

    private async Task<LetterboxdFilmsSnapshot> ReadAsync(
        Func<string, CancellationToken, Task<LetterboxdFilmsSnapshot>> read,
        string list,
        string username,
        CancellationToken ct)
    {
        var snapshot = await read(username, ct);
        if (!snapshot.IsComplete)
        {
            _logger.LogWarning(
                "Incomplete read of the Letterboxd {List} of {Username}: no change applied to that list",
                list,
                username);
        }

        return snapshot;
    }

    private async Task<HashSet<string>?> StillToWatchOnLetterboxdAsync(
        string userId,
        LetterboxdFilmsSnapshot? watchlist,
        CancellationToken ct)
    {
        if (watchlist is null)
            return null;
        if (watchlist.IsComplete)
            return watchlist.Films.Select(film => film.Slug).ToHashSet(StringComparer.OrdinalIgnoreCase);

        return (await _watchlist.ListByUserIdAsync(userId, int.MaxValue, ct))
            .Where(item => !string.IsNullOrEmpty(item.LetterboxdSlug))
            .Select(item => item.LetterboxdSlug!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
    }

    private async Task<LetterboxdListOutcome> ApplyWatchlistAsync(
        User user,
        LetterboxdFilmsSnapshot snapshot,
        CancellationToken ct)
    {
        var items = await _watchlist.ListByUserIdAsync(user.Id, int.MaxValue, ct);
        var onLetterboxd = snapshot.Films
            .Select(f => f.Slug)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        if (!snapshot.ConfirmsDepartures)
        {
            _logger.LogInformation(
                "Letterboxd watchlist of {Username} read up to {Read} of {Total} film(s) without a confirmed count: no film removed",
                user.LetterboxdUsername,
                snapshot.Films.Count,
                snapshot.Total);
        }

        var addition = await AddMissingAsync(user.Id, items, snapshot.Films, ct);
        ct.ThrowIfCancellationRequested();
        var removed = snapshot.ConfirmsDepartures
            ? await RemoveDepartedAsync(user.Id, items, onLetterboxd, addition.Relinked, ct)
            : 0;

        return new LetterboxdListOutcome(
            Target: LetterboxdImportTarget.Watchlist,
            Added: addition.Added,
            Removed: removed,
            UnmatchedTitles: addition.UnmatchedTitles,
            PendingChoices: addition.PendingChoices,
            TotalOnLetterboxd: snapshot.Total,
            TotalTruncated: LetterboxdTitleResolver.TotalTruncated(snapshot, addition.UnknownFilms));
    }

    private async Task<int> RemoveDepartedAsync(
        string userId,
        IReadOnlyList<WatchlistItem> items,
        HashSet<string> onLetterboxd,
        IReadOnlySet<(int TmdbId, MovieMediaType MediaType)> relinked,
        CancellationToken ct)
    {
        var removed = 0;
        foreach (var item in items)
        {
            if (string.IsNullOrEmpty(item.LetterboxdSlug)
                || onLetterboxd.Contains(item.LetterboxdSlug)
                || relinked.Contains((item.TmdbId, item.MediaType)))
                continue;

            if (await _watchlist.RemoveAsync(userId, item.TmdbId, item.MediaType, ct))
                removed++;
        }

        return removed;
    }

    private async Task<AdditionResult> AddMissingAsync(
        string userId,
        IReadOnlyList<WatchlistItem> items,
        IReadOnlyList<LetterboxdFilm> films,
        CancellationToken ct)
    {
        var knownSlugs = items
            .Where(i => !string.IsNullOrEmpty(i.LetterboxdSlug))
            .Select(i => i.LetterboxdSlug!)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        var unknown = films.Where(film => !knownSlugs.Contains(film.Slug)).ToList();

        var added = 0;
        var unmatched = new List<string>();
        var pending = new List<LetterboxdImportRowResponse>();
        var relinked = new HashSet<(int TmdbId, MovieMediaType MediaType)>();
        var rowIndex = 0;
        var pass = _writer.Open(userId, items);

        foreach (var film in unknown.Take(LetterboxdImportLimits.MaxRows))
        {
            ct.ThrowIfCancellationRequested();
            rowIndex++;
            var resolution = await _resolver.ResolveAsync(rowIndex, film, LetterboxdImportTarget.Watchlist, ct);
            if (resolution.Unmatched is { } unmatchedTitle)
            {
                unmatched.Add(unmatchedTitle);
                continue;
            }

            if (resolution.Confident is not { } confident)
            {
                pending.Add(resolution.Pending!);
                continue;
            }

            var write = await pass.WriteAsync(film.Slug, confident, ct);
            if (write == LetterboxdWatchlistWrite.Added)
                added++;
            else if (write == LetterboxdWatchlistWrite.Relinked)
                relinked.Add((confident.Id, confident.MediaType));
        }

        return new AdditionResult(added, unmatched, pending, relinked, unknown.Count);
    }

    private sealed record WatchlistPass(LetterboxdFilmsSnapshot Snapshot, LetterboxdListOutcome? Outcome);

    private sealed record AdditionResult(
        int Added,
        IReadOnlyList<string> UnmatchedTitles,
        IReadOnlyList<LetterboxdImportRowResponse> PendingChoices,
        IReadOnlySet<(int TmdbId, MovieMediaType MediaType)> Relinked,
        int UnknownFilms);
}
