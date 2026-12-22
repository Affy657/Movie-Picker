namespace MoviePicker.Api.Application.Ports;

public sealed record LetterboxdRating(double Average, int Count, string Url);

public sealed record LetterboxdRatingLookup(LetterboxdRating? Rating, bool IsAnswered)
{
    public static readonly LetterboxdRatingLookup Unavailable = new(null, false);

    public static readonly LetterboxdRatingLookup NotRated = new(null, true);

    public static LetterboxdRatingLookup Found(LetterboxdRating rating) => new(rating, true);
}

public interface ILetterboxdRatingSource
{
    Task<LetterboxdRatingLookup> FindAsync(int tmdbId, CancellationToken ct = default);
}
