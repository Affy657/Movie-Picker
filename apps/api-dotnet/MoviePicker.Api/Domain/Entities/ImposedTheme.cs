using System.Globalization;

namespace MoviePicker.Api.Domain.Entities;

public sealed record ImposedTheme
{
    public const int MaxGenres = 3;
    public const int EarliestYear = 1870;
    public const int LatestYear = 2100;

    public static readonly IReadOnlySet<int> FilmGenreIds = new HashSet<int>
    {
        28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 10770, 53, 10752, 37
    };

    private static readonly Dictionary<int, int[]> FilmGenresOfSeriesGenre = new()
    {
        [10759] = [28, 12],
        [10765] = [878, 14],
        [10768] = [10752]
    };

    public IReadOnlyList<int> GenreIds { get; init; } = [];
    public int? YearFrom { get; init; }
    public int? YearTo { get; init; }
    public ImposedPerson? Person { get; init; }

    public bool IsEmpty => GenreIds.Count == 0 && YearFrom is null && YearTo is null && Person is null;

    public bool Admits(Movie title) =>
        HasAnImposedGenre(title.GenreIds)
        && IsWithinThePeriod(title.Year)
        && (Person is null || Person.IsCreditedOn(title));

    private bool HasAnImposedGenre(IReadOnlyList<int> titleGenreIds) =>
        GenreIds.Count == 0
        || titleGenreIds.Count == 0
        || titleGenreIds.SelectMany(WithFilmEquivalents).Any(GenreIds.Contains);

    private static IEnumerable<int> WithFilmEquivalents(int genreId) =>
        FilmGenresOfSeriesGenre.TryGetValue(genreId, out var filmGenres) ? [genreId, .. filmGenres] : [genreId];

    private bool IsWithinThePeriod(string releaseYear)
    {
        if (!int.TryParse(releaseYear, NumberStyles.None, CultureInfo.InvariantCulture, out var year))
            return true;
        return (YearFrom is null || year >= YearFrom) && (YearTo is null || year <= YearTo);
    }
}

public sealed record ImposedPerson
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? ProfileUrl { get; init; }
    public bool Directs { get; init; }
    public IReadOnlyList<int> MovieIds { get; init; } = [];
    public IReadOnlyList<int> SeriesIds { get; init; } = [];

    public bool IsCreditedOn(Movie title) =>
        (title.MediaType == MovieMediaType.Tv ? SeriesIds : MovieIds).Contains(title.TmdbId);
}
