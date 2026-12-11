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

public interface ILetterboxdTopRefresher
{
    bool IsStale(LetterboxdTopRanking? ranking);

    Task<LetterboxdTopRefreshOutcome> RefreshIfStaleAsync(int filmBudget, CancellationToken ct = default);
}

public sealed class LetterboxdTopRefresher : ILetterboxdTopRefresher
{
    public const int ScheduledFilmBudget = 300;

    public static readonly TimeSpan FreshFor = TimeSpan.FromDays(1);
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
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;
    private readonly ILogger<LetterboxdTopRefresher> _logger;

    public LetterboxdTopRefresher(
        ILetterboxdTopSource source,
        ILetterboxdTopRepository repository,
        ITmdbMovieSearch tmdb,
        IPosterImageStore posters,
        ISharedQuota quota,
        IOptions<MoviePickerOptions> options,
        TimeProvider clock,
        ILogger<LetterboxdTopRefresher> logger)
    {
        _source = source;
        _repository = repository;
        _tmdb = tmdb;
        _posters = posters;
        _quota = quota;
        _options = options.Value;
        _clock = clock;
        _logger = logger;
    }

    public bool IsStale(LetterboxdTopRanking? ranking) =>
        ranking is null || _clock.GetUtcNow() - ranking.RefreshedAt >= FreshFor;

    public async Task<LetterboxdTopRefreshOutcome> RefreshIfStaleAsync(int filmBudget, CancellationToken ct = default)
    {
        if (!IsStale(await _repository.GetRankingAsync(ct)))
            return LetterboxdTopRefreshOutcome.Fresh;

        if (!_options.HasTmdbCredentials
            || !await _quota.TryConsumeAsync(AttemptScope, AttemptSubject, 1, AttemptWindow, ct))
            return LetterboxdTopRefreshOutcome.Skipped;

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
                var film = await FilmAsync(tmdbId, ct);
                return film is null ? null : new LetterboxdFilmRecord(slug, film, _clock.GetUtcNow());
            default:
                return null;
        }
    }

    private async Task<LetterboxdTopFilm?> FilmAsync(int tmdbId, CancellationToken ct)
    {
        var french = await _tmdb.GetDetailsAsync(tmdbId, MovieMediaType.Movie, CatalogLanguage.French, ct);
        var english = await _tmdb.GetDetailsAsync(tmdbId, MovieMediaType.Movie, CatalogLanguage.English, ct);
        if (french is null || english is null)
        {
            _logger.LogWarning("TMDB gave no details for {TmdbId} of the Letterboxd top 500", tmdbId);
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
