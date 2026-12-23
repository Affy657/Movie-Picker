using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed record LetterboxdProfileReading(
    IReadOnlyList<LetterboxdQueuedFilm> Films,
    IReadOnlyList<LetterboxdListTally> Lists,
    bool MayAnswerLater)
{
    public bool NothingRead => Lists.All(list => list.Error is not null);
}

public sealed class LetterboxdProfileReader
{
    public static readonly TimeSpan Budget = TimeSpan.FromMinutes(3);

    private readonly ILetterboxdWatchlistClient _letterboxd;
    private readonly IWatchlistRepository _watchlist;
    private readonly IWatchedTitleRepository _watched;
    private readonly LetterboxdWatchedWriter _watchedWriter;
    private readonly ILogger<LetterboxdProfileReader> _logger;

    public LetterboxdProfileReader(
        ILetterboxdWatchlistClient letterboxd,
        IWatchlistRepository watchlist,
        IWatchedTitleRepository watched,
        LetterboxdWatchedWriter watchedWriter,
        ILogger<LetterboxdProfileReader> logger)
    {
        _letterboxd = letterboxd;
        _watchlist = watchlist;
        _watched = watched;
        _watchedWriter = watchedWriter;
        _logger = logger;
    }

    public async Task<LetterboxdProfileReading> ReadAsync(
        User user,
        IReadOnlyCollection<LetterboxdImportTarget> requested,
        CancellationToken ct)
    {
        var username = user.LetterboxdUsername ?? string.Empty;
        var reading = new Reading();
        LetterboxdFilmsSnapshot? toWatch = user.LetterboxdSyncWatchlist ? LetterboxdFilmsSnapshot.Failed() : null;
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(ct);
        budget.CancelAfter(Budget);

        if (requested.Contains(LetterboxdImportTarget.Watchlist))
        {
            toWatch = await ReadListAsync(_letterboxd.GetWatchlistAsync, LetterboxdImportTarget.Watchlist, username, budget.Token, ct);
            if (reading.Accept(LetterboxdImportTarget.Watchlist, toWatch))
                await QueueWatchlistAsync(user.Id, toWatch, reading, ct);
        }

        if (requested.Contains(LetterboxdImportTarget.Watched))
        {
            var watched = await ReadListAsync(_letterboxd.GetWatchedFilmsAsync, LetterboxdImportTarget.Watched, username, budget.Token, ct);
            if (reading.Accept(LetterboxdImportTarget.Watched, watched))
                await QueueWatchedAsync(user, watched, await StillToWatchAsync(user.Id, toWatch, ct), reading, ct);
        }

        return new LetterboxdProfileReading(reading.Films, reading.Lists, reading.MayAnswerLater);
    }

    private async Task<LetterboxdFilmsSnapshot> ReadListAsync(
        Func<string, CancellationToken, Task<LetterboxdFilmsSnapshot>> read,
        LetterboxdImportTarget list,
        string username,
        CancellationToken budget,
        CancellationToken ct)
    {
        try
        {
            return await read(username, budget);
        }
        catch (Exception ex) when (ex is HttpRequestException or OperationCanceledException && !ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Letterboxd {List} of {Username} not read within the {Budget} budget", list, username, Budget);
            return LetterboxdFilmsSnapshot.Failed(mayAnswerLater: true);
        }
    }

    private async Task QueueWatchlistAsync(
        string userId,
        LetterboxdFilmsSnapshot snapshot,
        Reading reading,
        CancellationToken ct)
    {
        var linked = LinkedSlugs((await _watchlist.ListByUserIdAsync(userId, int.MaxValue, ct)).Select(item => item.LetterboxdSlug));
        reading.Queue(LetterboxdImportTarget.Watchlist, snapshot, linked, snapshot.Films.Where(film => !linked.Contains(film.Slug)), _ => false);
    }

    private async Task QueueWatchedAsync(
        User user,
        LetterboxdFilmsSnapshot snapshot,
        HashSet<string>? stillToWatch,
        Reading reading,
        CancellationToken ct)
    {
        var entries = await _watched.ListByOwnerAsync(user.Id, ct);
        var bySlug = entries
            .Where(entry => !string.IsNullOrEmpty(entry.LetterboxdSlug))
            .GroupBy(entry => entry.LetterboxdSlug!, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.OrdinalIgnoreCase);
        foreach (var film in snapshot.Films)
        {
            if (bySlug.TryGetValue(film.Slug, out var entry))
                await _watchedWriter.FollowRatingAsync(entry, film.Rating, ct);
        }

        var offeredAsChoices = LetterboxdPendingChoiceKey.WatchedSlugsOf(user.LetterboxdPendingChoiceKeys);
        reading.Queue(
            LetterboxdImportTarget.Watched,
            snapshot,
            LinkedSlugs(entries.Where(entry => entry.Origin == WatchedOrigin.Letterboxd).Select(entry => entry.LetterboxdSlug)),
            snapshot.Films.Where(film => !bySlug.ContainsKey(film.Slug)).OrderBy(film => offeredAsChoices.Contains(film.Slug)),
            slug => stillToWatch?.Contains(slug) == true);
    }

    private async Task<HashSet<string>?> StillToWatchAsync(string userId, LetterboxdFilmsSnapshot? toWatch, CancellationToken ct)
    {
        if (toWatch is null)
            return null;
        return toWatch.IsComplete
            ? SlugsOf(toWatch)
            : LinkedSlugs((await _watchlist.ListByUserIdAsync(userId, int.MaxValue, ct)).Select(item => item.LetterboxdSlug));
    }

    private static HashSet<string> SlugsOf(LetterboxdFilmsSnapshot snapshot) =>
        snapshot.Films.Select(film => film.Slug).ToHashSet(StringComparer.OrdinalIgnoreCase);

    private static HashSet<string> LinkedSlugs(IEnumerable<string?> slugs) =>
        slugs.Where(slug => !string.IsNullOrEmpty(slug)).Select(slug => slug!).ToHashSet(StringComparer.OrdinalIgnoreCase);

    private sealed class Reading
    {
        public List<LetterboxdQueuedFilm> Films { get; } = [];

        public List<LetterboxdListTally> Lists { get; } = [];

        public bool MayAnswerLater { get; private set; }

        public bool Accept(LetterboxdImportTarget list, LetterboxdFilmsSnapshot snapshot)
        {
            if (snapshot.IsComplete)
                return true;
            MayAnswerLater |= snapshot.MayAnswerLater;
            Lists.Add(new LetterboxdListTally(list) { Error = LetterboxdListStatus.UnreadError(list) });
            return false;
        }

        public void Queue(
            LetterboxdImportTarget list,
            LetterboxdFilmsSnapshot snapshot,
            HashSet<string> linked,
            IEnumerable<LetterboxdFilm> unknown,
            Func<string, bool> keepOnWatchlist)
        {
            foreach (var film in unknown)
            {
                Films.Add(new LetterboxdQueuedFilm(
                    Films.Count + 1,
                    list,
                    film.Title,
                    film.Year,
                    film.Slug,
                    film.Rating,
                    film.WatchedOn,
                    film.TmdbId,
                    keepOnWatchlist(film.Slug)));
            }

            Lists.Add(new LetterboxdListTally(list)
            {
                TotalOnLetterboxd = snapshot.Total,
                TotalTruncated = Math.Max(0, snapshot.Total - snapshot.Films.Count),
                Partial = !snapshot.ConfirmsDepartures,
                DepartedSlugs = snapshot.ConfirmsDepartures ? [.. linked.Except(SlugsOf(snapshot), StringComparer.OrdinalIgnoreCase)] : []
            });
        }
    }
}
