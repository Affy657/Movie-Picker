using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Letterboxd;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class LetterboxdFilmSlugsTests
{
    [Theory]
    [InlineData("Inception", "inception")]
    [InlineData("Amélie", "amelie")]
    [InlineData("WALL·E", "walle")]
    [InlineData("Schindler's List", "schindlers-list")]
    [InlineData("Schindler’s List", "schindlers-list")]
    [InlineData("E.T. the Extra-Terrestrial", "et-the-extra-terrestrial")]
    [InlineData("Fast & Furious", "fast-furious")]
    [InlineData("Monsters, Inc.", "monsters-inc")]
    [InlineData("Birdman or (The Unexpected Virtue of Ignorance)", "birdman-or-the-unexpected-virtue-of-ignorance")]
    public void LikelyFor_SpellsTheTitleTheWayLetterboxdDoes(string title, string slug)
    {
        Assert.Equal([slug], LetterboxdFilmSlugs.LikelyFor(new LetterboxdRatedFilm(1, title, title, null)));
    }

    [Fact]
    public void LikelyFor_FilmWithAYearAndAnOriginalTitle_TriesEveryAddress()
    {
        var film = new LetterboxdRatedFilm(1, "The Intouchables", "Intouchables", "2011");

        Assert.Equal(
            ["the-intouchables", "the-intouchables-2011", "intouchables", "intouchables-2011"],
            LetterboxdFilmSlugs.LikelyFor(film));
    }

    [Fact]
    public void LikelyFor_TitleInAnotherAlphabet_IsLeftOut()
    {
        var film = new LetterboxdRatedFilm(129, "Spirited Away", "千と千尋の神隠し", null);

        Assert.Equal(["spirited-away"], LetterboxdFilmSlugs.LikelyFor(film));
    }

    [Theory]
    [InlineData("")]
    [InlineData("...")]
    public void LikelyFor_TitleWithoutALetter_HasNoAddress(string title)
    {
        Assert.Empty(LetterboxdFilmSlugs.LikelyFor(new LetterboxdRatedFilm(1, title, null, "2020")));
    }
}
