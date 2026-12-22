using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public sealed class StubLetterboxdTopSource : ILetterboxdTopSource
{
    public const int StubbedFilmCount = 12;

    private const int FirstStubFilmId = 999_001;
    private const string SlugPrefix = "stub-film-";

    private static readonly DateTimeOffset StubUpdatedAt = new(2026, 12, 7, 15, 44, 19, TimeSpan.Zero);

    public Task<LetterboxdTopListing?> ReadListingAsync(CancellationToken ct = default) =>
        Task.FromResult<LetterboxdTopListing?>(new LetterboxdTopListing(
            StubUpdatedAt,
            [.. Enumerable.Range(1, StubbedFilmCount).Select(rank => new LetterboxdListedFilm(rank, $"{SlugPrefix}{rank}"))]));

    public Task<LetterboxdFilmLookup> FindFilmAsync(string slug, CancellationToken ct = default) =>
        Task.FromResult(
            slug.StartsWith(SlugPrefix, StringComparison.Ordinal)
            && int.TryParse(slug[SlugPrefix.Length..], out var rank)
            && rank is >= 1 and <= StubbedFilmCount
                ? LetterboxdFilmLookup.Movie(FirstStubFilmId + rank - 1)
                : LetterboxdFilmLookup.NotAMovie);
}
