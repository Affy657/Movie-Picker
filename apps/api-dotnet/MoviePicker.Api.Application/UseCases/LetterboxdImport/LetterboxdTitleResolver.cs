using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed record LetterboxdResolution(
    TmdbSearchItem? Confident,
    LetterboxdImportRowResponse? Pending,
    string? Unmatched,
    bool CatalogUnavailable = false);

public sealed record LetterboxdFilmToResolve(int RowIndex, LetterboxdFilm Film, LetterboxdImportTarget Target);

public sealed class LetterboxdTitleResolver
{
    private const int ParallelLookups = 4;

    private readonly ITmdbMovieSearch _tmdb;

    public LetterboxdTitleResolver(ITmdbMovieSearch tmdb)
    {
        _tmdb = tmdb;
    }

    public async Task<LetterboxdResolution> ResolveAsync(
        int rowIndex,
        LetterboxdFilm film,
        LetterboxdImportTarget target,
        CancellationToken ct)
    {
        var candidates = await LetterboxdTmdbMatcher.FindCandidatesAsync(_tmdb, film.Title, film.Year, ct);
        if (candidates is null)
            return new LetterboxdResolution(null, null, FormatFilm(film), CatalogUnavailable: true);
        if (candidates.Count == 0)
            return new LetterboxdResolution(null, null, FormatFilm(film));

        var confident = KnownToLetterboxd(film, candidates)
            ?? LetterboxdTmdbMatcher.SelectConfident(film.Title, film.Year, candidates)
            ?? await KnownInEnglishAsync(film, candidates, ct);
        return confident is null
            ? new LetterboxdResolution(null, await ToRowAsync(rowIndex, film, target, candidates, ct), null)
            : new LetterboxdResolution(confident, null, null);
    }

    public async Task<LetterboxdResolution[]> ResolveAllAsync(
        IReadOnlyList<LetterboxdFilmToResolve> films,
        CancellationToken ct)
    {
        var resolutions = new LetterboxdResolution[films.Count];
        await Parallel.ForEachAsync(
            Enumerable.Range(0, films.Count),
            new ParallelOptions { MaxDegreeOfParallelism = ParallelLookups, CancellationToken = ct },
            async (index, token) =>
            {
                var (rowIndex, film, target) = films[index];
                resolutions[index] = await ResolveAsync(rowIndex, film, target, token);
            });
        return resolutions;
    }

    private static TmdbSearchItem? KnownToLetterboxd(LetterboxdFilm film, IReadOnlyList<TmdbSearchItem> candidates) =>
        candidates.FirstOrDefault(candidate => candidate.Id == film.TmdbId && candidate.MediaType == MovieMediaType.Movie);

    private async Task<TmdbSearchItem?> KnownInEnglishAsync(
        LetterboxdFilm film,
        IReadOnlyList<TmdbSearchItem> candidates,
        CancellationToken ct)
    {
        var movies = candidates.Where(candidate => candidate.MediaType == MovieMediaType.Movie).ToList();
        var inEnglish = await Task.WhenAll(movies.Select(async movie =>
        {
            var details = await GetDetailsAsync(movie, CatalogLanguage.English, ct);
            return movie with { Title = details?.Title ?? string.Empty, OriginalTitle = null };
        }));
        var chosen = LetterboxdTmdbMatcher.SelectConfident(film.Title, film.Year, inEnglish);
        return chosen is null ? null : movies.First(movie => movie.Id == chosen.Id);
    }

    public static int TotalTruncated(LetterboxdFilmsSnapshot snapshot, int unknownFilms) =>
        Math.Max(0, snapshot.Total - snapshot.Films.Count) + Math.Max(0, unknownFilms - LetterboxdImportLimits.MaxRows);

    private static string FormatFilm(LetterboxdFilm film) =>
        film.Year.Length > 0 ? $"{film.Title} ({film.Year})" : film.Title;

    private async Task<LetterboxdImportRowResponse> ToRowAsync(
        int rowIndex,
        LetterboxdFilm film,
        LetterboxdImportTarget target,
        IReadOnlyList<TmdbSearchItem> candidates,
        CancellationToken ct)
    {
        var details = await Task.WhenAll(candidates.Select(c => GetDetailsAsync(c, CatalogLanguage.French, ct)));
        var withCandidates = candidates.Select((c, i) => new LetterboxdImportCandidateResponse
        {
            TmdbId = c.Id,
            MediaType = c.MediaType,
            Title = c.Title,
            Year = c.Year,
            PosterPath = c.PosterPath,
            VoteAverage = c.VoteAverage,
            GenreIds = c.GenreIds ?? [],
            RuntimeMinutes = details[i]?.Runtime
        }).ToList();

        return new LetterboxdImportRowResponse
        {
            RowIndex = rowIndex,
            Title = film.Title,
            Year = film.Year,
            LetterboxdSlug = film.Slug,
            Target = target,
            Rating = target == LetterboxdImportTarget.Watched ? film.Rating : null,
            WatchedOn = target == LetterboxdImportTarget.Watched ? film.WatchedOn : null,
            Candidates = withCandidates
        };
    }

    private async Task<TmdbMovieDetails?> GetDetailsAsync(TmdbSearchItem title, CatalogLanguage language, CancellationToken ct)
    {
        try
        {
            return await _tmdb.GetDetailsAsync(title.Id, title.MediaType, language, ct);
        }
        catch (HttpRequestException)
        {
            return null;
        }
    }
}
