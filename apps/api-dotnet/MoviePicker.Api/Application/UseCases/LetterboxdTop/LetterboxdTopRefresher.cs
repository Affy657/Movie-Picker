using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdTop;

public enum LetterboxdTopRefreshOutcome
{
    Fresh,
    Skipped,
    Failed,
    Pending,
    Published
}

public enum LetterboxdTopRefreshTrigger
{
    Schedule,
    Visitor
}

public interface ILetterboxdTopRefresher
{
    bool IsDue(LetterboxdTopRanking? ranking, LetterboxdTopRefreshTrigger trigger);

    Task<LetterboxdTopRefreshOutcome> RefreshAsync(LetterboxdTopRefreshTrigger trigger, CancellationToken ct = default);
}

public sealed class LetterboxdTopRefresher : ILetterboxdTopRefresher
{
    public const int ScheduledFilmBudget = 120;
    public const int VisitorFilmBudget = 20;

    public static readonly TimeSpan ScheduledRefreshAfter = TimeSpan.FromHours(20);
    public static readonly TimeSpan VisitorRefreshAfter = TimeSpan.FromDays(2);
    public static readonly TimeSpan FilmCheckedFor = TimeSpan.FromDays(30);
    public static readonly TimeSpan AttemptWindow = TimeSpan.FromMinutes(10);

    private const string AttemptScope = "letterboxd-top-refresh";
    private const string AttemptSubject = "outbound";
    private const int LookupParallelism = 4;

    private readonly ILetterboxdTopSource _source;
    private readonly ILetterboxdTopRepository _repository;
    private readonly ITmdbMovieSearch _tmdb;
    private readonly IPosterImageStore _posters;
    private readonly ISharedQuota _quota;
    private readonly LetterboxdTopRefreshGate _gate;
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;
    private readonly ILogger<LetterboxdTopRefresher> _logger;

    public LetterboxdTopRefresher(
        ILetterboxdTopSource source,
        ILetterboxdTopRepository repository,
        ITmdbMovieSearch tmdb,
        IPosterImageStore posters,
        ISharedQuota quota,
        LetterboxdTopRefreshGate gate,
        IOptions<MoviePickerOptions> options,
        TimeProvider clock,
        ILogger<LetterboxdTopRefresher> logger)
    {
        _source = source;
        _repository = repository;
        _tmdb = tmdb;
        _posters = posters;
        _quota = quota;
        _gate = gate;
        _options = options.Value;
        _clock = clock;
        _logger = logger;
    }

    public bool IsDue(LetterboxdTopRanking? ranking, LetterboxdTopRefreshTrigger trigger) =>
        ranking is null || _clock.GetUtcNow() - ranking.RefreshedAt >= RefreshAfter(trigger);

    public async Task<LetterboxdTopRefreshOutcome> RefreshAsync(LetterboxdTopRefreshTrigger trigger, CancellationToken ct = default)
    {
        if (!IsDue(await _repository.GetRankingAsync(ct), trigger))
            return LetterboxdTopRefreshOutcome.Fresh;
        if (!_options.HasTmdbCredentials || !_gate.TryEnter(_clock.GetUtcNow(), AttemptWindow))
            return LetterboxdTopRefreshOutcome.Skipped;

        try
        {
            return await _quota.TryConsumeAsync(AttemptScope, AttemptSubject, 1, AttemptWindow, ct)
                ? await RefreshListingAsync(FilmBudget(trigger), ct)
                : LetterboxdTopRefreshOutcome.Skipped;
        }
        finally
        {
            _gate.Leave();
        }
    }

    private async Task<LetterboxdTopRefreshOutcome> RefreshListingAsync(int filmBudget, CancellationToken ct)
    {
        var listing = await _source.ReadListingAsync(ct);
        if (listing is null)
            return LetterboxdTopRefreshOutcome.Failed;

        var slugs = listing.Films.Select(film => film.Slug).ToList();
        var known = new ConcurrentDictionary<string, LetterboxdFilmRecord>(
            await _repository.GetFilmsAsync(slugs, ct),
            StringComparer.Ordinal);
        await CheckFilmsAsync(ToCheck(slugs, known, filmBudget), known, ct);

        var missing = slugs.Count(slug => !known.ContainsKey(slug));
        if (missing > 0)
        {
            _logger.LogInformation("Letterboxd top 500 still waits for {Missing} film(s) before being published", missing);
            return LetterboxdTopRefreshOutcome.Pending;
        }

        await _repository.SaveRankingAsync(RankingOf(listing, known), ct);
        return LetterboxdTopRefreshOutcome.Published;
    }

    private static TimeSpan RefreshAfter(LetterboxdTopRefreshTrigger trigger) =>
        trigger == LetterboxdTopRefreshTrigger.Schedule ? ScheduledRefreshAfter : VisitorRefreshAfter;

    private static int FilmBudget(LetterboxdTopRefreshTrigger trigger) =>
        trigger == LetterboxdTopRefreshTrigger.Schedule ? ScheduledFilmBudget : VisitorFilmBudget;

    private List<string> ToCheck(
        IReadOnlyList<string> slugs,
        ConcurrentDictionary<string, LetterboxdFilmRecord> known,
        int filmBudget)
    {
        var now = _clock.GetUtcNow();
        var unknown = slugs.Where(slug => !known.ContainsKey(slug));
        var aging = slugs.Where(slug => known.TryGetValue(slug, out var record) && now - record.CheckedAt >= FilmCheckedFor);
        return [.. unknown.Concat(aging).Take(Math.Max(filmBudget, 0))];
    }

    private Task CheckFilmsAsync(
        IReadOnlyList<string> slugs,
        ConcurrentDictionary<string, LetterboxdFilmRecord> known,
        CancellationToken ct) =>
        Parallel.ForEachAsync(
            slugs,
            new ParallelOptions { MaxDegreeOfParallelism = LookupParallelism, CancellationToken = ct },
            async (slug, token) =>
            {
                if (await CheckFilmAsync(slug, token) is not { } record)
                    return;
                await _repository.SaveFilmAsync(record, token);
                known[slug] = record;
            });

    private async Task<LetterboxdFilmRecord?> CheckFilmAsync(string slug, CancellationToken ct)
    {
        var lookup = await _source.FindFilmAsync(slug, ct);
        switch (lookup.Outcome)
        {
            case LetterboxdFilmLookupOutcome.NotAMovie:
                return new LetterboxdFilmRecord(slug, null, _clock.GetUtcNow());
            case LetterboxdFilmLookupOutcome.Movie when lookup.TmdbId is int tmdbId:
                return await FilmRecordAsync(slug, tmdbId, ct);
            default:
                return null;
        }
    }

    private async Task<LetterboxdFilmRecord?> FilmRecordAsync(string slug, int tmdbId, CancellationToken ct)
    {
        try
        {
            return new LetterboxdFilmRecord(slug, await FilmAsync(tmdbId, ct), _clock.GetUtcNow());
        }
        catch (Exception ex) when (ex is HttpRequestException || (ex is TaskCanceledException && !ct.IsCancellationRequested))
        {
            _logger.LogWarning(ex, "TMDB could not be read for {TmdbId} of the Letterboxd top 500", tmdbId);
            return null;
        }
    }

    private async Task<LetterboxdTopFilm?> FilmAsync(int tmdbId, CancellationToken ct)
    {
        var french = await _tmdb.GetDetailsAsync(tmdbId, MovieMediaType.Movie, CatalogLanguage.French, ct);
        var english = await _tmdb.GetDetailsAsync(tmdbId, MovieMediaType.Movie, CatalogLanguage.English, ct);
        if (french is null || english is null)
        {
            _logger.LogWarning("TMDB gave no details for {TmdbId} of the Letterboxd top 500, left out", tmdbId);
            return null;
        }

        return new LetterboxdTopFilm
        {
            TmdbId = tmdbId,
            Year = YearOf(french.ReleaseDate),
            VoteAverage = french.VoteAverage,
            RuntimeMinutes = french.Runtime,
            GenreIds = french.GenreIds,
            French = new LetterboxdTopTitle(french.Title, _posters.ToPublicPosterPath(french.PosterUrl)),
            English = new LetterboxdTopTitle(english.Title, _posters.ToPublicPosterPath(english.PosterUrl ?? french.PosterUrl))
        };
    }

    private LetterboxdTopRanking RankingOf(
        LetterboxdTopListing listing,
        ConcurrentDictionary<string, LetterboxdFilmRecord> known) =>
        new(
            listing.UpdatedAt,
            _clock.GetUtcNow(),
            [
                .. listing.Films
                    .Where(listed => known[listed.Slug].Film is not null)
                    .Select(listed => new LetterboxdTopEntry(listed.Rank, listed.Slug, known[listed.Slug].Film!))
            ]);

    private static string YearOf(string? releaseDate) =>
        releaseDate is { Length: >= 4 } ? releaseDate[..4] : string.Empty;
}
