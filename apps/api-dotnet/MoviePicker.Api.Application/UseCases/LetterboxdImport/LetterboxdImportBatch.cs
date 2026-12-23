using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed record LetterboxdBatchResult(LetterboxdListTally Written, int RemovedFromWatchlist = 0);

public sealed class LetterboxdImportBatch
{
    private readonly LetterboxdTitleResolver _resolver;
    private readonly LetterboxdSelectionsWriter _exportWriter;
    private readonly LetterboxdWatchlistWriter _watchlistWriter;
    private readonly LetterboxdWatchedWriter _watchedWriter;
    private readonly IWatchlistRepository _watchlist;
    private LetterboxdWatchlistWriter.Pass? _watchlistPass;

    public LetterboxdImportBatch(
        ITmdbMovieSearch tmdb,
        LetterboxdSelectionsWriter exportWriter,
        LetterboxdWatchlistWriter watchlistWriter,
        LetterboxdWatchedWriter watchedWriter,
        IWatchlistRepository watchlist)
    {
        _resolver = new LetterboxdTitleResolver(tmdb);
        _exportWriter = exportWriter;
        _watchlistWriter = watchlistWriter;
        _watchedWriter = watchedWriter;
        _watchlist = watchlist;
    }

    public async Task<IReadOnlyList<LetterboxdResolution>?> ResolveAsync(
        IReadOnlyList<LetterboxdQueuedFilm> films,
        bool acceptUnavailableTitles,
        CancellationToken ct)
    {
        try
        {
            var resolutions = await _resolver.ResolveAllAsync([.. films.Select(ToResolve)], ct);
            var unavailable = resolutions.Count(resolution => resolution.CatalogUnavailable);
            return unavailable == 0 || (acceptUnavailableTitles && unavailable < resolutions.Length) ? resolutions : null;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
        {
            return null;
        }
    }

    public async Task<LetterboxdBatchResult> WriteAsync(
        string userId,
        LetterboxdImportKind kind,
        IReadOnlyList<LetterboxdQueuedFilm> films,
        IReadOnlyList<LetterboxdResolution> resolutions,
        CancellationToken ct)
    {
        var target = films[0].Target;
        var found = films.Zip(resolutions)
            .Where(pair => pair.Second.Confident is not null)
            .Select(pair => (Film: pair.First, Title: pair.Second.Confident!))
            .ToList();
        var tally = new LetterboxdListTally(target)
        {
            UnmatchedTitles = [.. resolutions.Select(resolution => resolution.Unmatched).OfType<string>()],
            PendingChoices = [.. resolutions.Select(resolution => resolution.Pending).Where(pending => pending is not null).Select(pending => pending!)]
        };

        if (kind == LetterboxdImportKind.Export)
            return new LetterboxdBatchResult(await WriteExportAsync(userId, tally, found, ct));
        return target == LetterboxdImportTarget.Watched
            ? await WriteWatchedAsync(userId, tally, found, ct)
            : new LetterboxdBatchResult(await WriteWatchlistAsync(userId, tally, found, ct));
    }

    private async Task<LetterboxdListTally> WriteExportAsync(
        string userId,
        LetterboxdListTally tally,
        List<(LetterboxdQueuedFilm Film, TmdbSearchItem Title)> found,
        CancellationToken ct)
    {
        var written = tally.Target == LetterboxdImportTarget.Watched
            ? await _exportWriter.WriteWatchedAsync(
                userId,
                [.. found.Select(pair => LetterboxdTitleRequests.ToWatched(pair.Title, pair.Film.Rating, pair.Film.WatchedOn))],
                ct)
            : await _exportWriter.WriteWatchlistAsync(
                userId,
                [.. found.Select(pair => LetterboxdTitleRequests.ToWatchlist(pair.Title))],
                ct);
        return tally with { Added = written.Added, AlreadyPresent = written.AlreadyPresent };
    }

    private async Task<LetterboxdListTally> WriteWatchlistAsync(
        string userId,
        LetterboxdListTally tally,
        List<(LetterboxdQueuedFilm Film, TmdbSearchItem Title)> found,
        CancellationToken ct)
    {
        _watchlistPass ??= _watchlistWriter.Open(userId, await _watchlist.ListByUserIdAsync(userId, int.MaxValue, ct));
        var added = 0;
        var alreadyPresent = 0;
        foreach (var (film, title) in found)
        {
            var write = await _watchlistPass.WriteAsync(film.Slug, title, ct);
            if (write == LetterboxdWatchlistWrite.Added)
                added++;
            else if (write == LetterboxdWatchlistWrite.Relinked)
                alreadyPresent++;
        }

        return tally with { Added = added, AlreadyPresent = alreadyPresent };
    }

    private async Task<LetterboxdBatchResult> WriteWatchedAsync(
        string userId,
        LetterboxdListTally tally,
        List<(LetterboxdQueuedFilm Film, TmdbSearchItem Title)> found,
        CancellationToken ct)
    {
        var added = 0;
        var removedFromWatchlist = 0;
        foreach (var (film, title) in found)
        {
            var selection = LetterboxdTitleRequests.ToWatched(title, film.Rating, film.WatchedOn, film.Slug);
            var write = await _watchedWriter.WriteAsync(userId, selection, film.KeepOnWatchlist, ct);
            if (write.Added)
                added++;
            if (write.RemovedFromWatchlist)
                removedFromWatchlist++;
        }

        return new LetterboxdBatchResult(tally with { Added = added, AlreadyPresent = found.Count - added }, removedFromWatchlist);
    }

    private static LetterboxdFilmToResolve ToResolve(LetterboxdQueuedFilm film) => new(
        film.RowIndex,
        new LetterboxdFilm(film.Slug, film.Title, film.Year, film.Rating, film.WatchedOn, film.TmdbId),
        film.Target);
}
