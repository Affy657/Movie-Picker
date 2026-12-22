namespace MoviePicker.Api.Application.Ports;

public sealed record LetterboxdListedFilm(int Rank, string Slug);

public sealed record LetterboxdTopListing(DateTimeOffset? UpdatedAt, IReadOnlyList<LetterboxdListedFilm> Films);

public enum LetterboxdFilmLookupOutcome
{
    Movie,
    NotAMovie,
    Unavailable
}

public sealed record LetterboxdFilmLookup(LetterboxdFilmLookupOutcome Outcome, int? TmdbId)
{
    public static readonly LetterboxdFilmLookup NotAMovie = new(LetterboxdFilmLookupOutcome.NotAMovie, null);

    public static readonly LetterboxdFilmLookup Unavailable = new(LetterboxdFilmLookupOutcome.Unavailable, null);

    public static LetterboxdFilmLookup Movie(int tmdbId) => new(LetterboxdFilmLookupOutcome.Movie, tmdbId);
}

public interface ILetterboxdTopSource
{
    Task<LetterboxdTopListing?> ReadListingAsync(CancellationToken ct = default);

    Task<LetterboxdFilmLookup> FindFilmAsync(string slug, CancellationToken ct = default);
}
