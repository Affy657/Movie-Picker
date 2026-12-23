using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public sealed class StubLetterboxdRatingSource : ILetterboxdRatingSource
{
    private const int StubFilmId = 999_001;
    private const string StubFilmPage = "https://letterboxd.com/film/stub-film/";

    private static readonly LetterboxdRatingLookup StubFilmRating =
        LetterboxdRatingLookup.Found(new LetterboxdRating(3.87, 12_408, StubFilmPage));

    public Task<LetterboxdRatingLookup> FindAsync(LetterboxdRatedFilm film, CancellationToken ct = default) =>
        Task.FromResult(film.TmdbId == StubFilmId ? StubFilmRating : LetterboxdRatingLookup.NotRated);
}
