using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Letterboxd;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class StubLetterboxdRatingSourceTests
{
    [Fact]
    public async Task FindAsync_StubFilm_HasARating()
    {
        var lookup = await new StubLetterboxdRatingSource().FindAsync(new LetterboxdRatedFilm(999_001, "Film", null, null));

        Assert.Equal(new LetterboxdRating(3.87, 12_408, "https://letterboxd.com/film/stub-film/"), lookup.Rating);
    }

    [Fact]
    public async Task FindAsync_AnyOtherFilm_HasNone()
    {
        Assert.Equal(LetterboxdRatingLookup.NotRated, await new StubLetterboxdRatingSource().FindAsync(new LetterboxdRatedFilm(999_002, "Film", null, null)));
    }
}
