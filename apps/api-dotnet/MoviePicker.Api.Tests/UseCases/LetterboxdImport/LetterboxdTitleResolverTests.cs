using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdImport;

public sealed class LetterboxdTitleResolverTests
{
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();

    private void GivenCatalogue(params (TmdbSearchItem Found, string? EnglishTitle)[] titles)
    {
        _tmdb
            .Setup(t => t.SearchTitlesAsync(
                It.IsAny<string>(), true, CatalogLanguage.French, It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([.. titles.Select(title => title.Found)]);
        foreach (var (found, englishTitle) in titles)
        {
            _tmdb
                .Setup(t => t.GetDetailsAsync(found.Id, found.MediaType, CatalogLanguage.English, It.IsAny<CancellationToken>()))
                .ReturnsAsync(englishTitle is null ? null : Details(found, englishTitle));
        }
    }

    private static TmdbSearchItem Movie(int id, string title, string year, string originalTitle) =>
        new(id, MovieMediaType.Movie, title, year, null, 7.0, originalTitle);

    private static TmdbMovieDetails Details(TmdbSearchItem found, string title) => new(
        found.Id, title, null, null, null, [], null, [], [], $"{found.Year}-01-01");

    private Task<LetterboxdResolution> ResolveAsync(string title, string year) =>
        new LetterboxdTitleResolver(_tmdb.Object).ResolveAsync(
            1, new LetterboxdFilm("slug", title, year), LetterboxdImportTarget.Watchlist, CancellationToken.None);

    [Fact]
    public async Task ResolveAsync_TitleKnownInEnglishOnly_IsFoundWithoutAsking()
    {
        GivenCatalogue((Movie(2204, "Alice dans les villes", "1974", "Alice in den Städten"), "Alice in the Cities"));

        var resolution = await ResolveAsync("Alice in the Cities", "1974");

        Assert.Equal((2204, "Alice dans les villes"), (resolution.Confident?.Id, resolution.Confident?.Title));
        Assert.Null(resolution.Pending);
    }

    [Fact]
    public async Task ResolveAsync_EnglishTitleOfOneCandidateAmongSeveral_TellsWhichOne()
    {
        GivenCatalogue(
            (Movie(1, "La Source", "1960", "Jungfrukällan"), "The Virgin Spring"),
            (Movie(2, "Le Printemps", "1960", "Våren"), "Spring"));

        Assert.Equal(1, (await ResolveAsync("The Virgin Spring", "1960")).Confident?.Id);
    }

    [Fact]
    public async Task ResolveAsync_OnlyCandidateIsAnotherFilmOfThatYear_StillAsks()
    {
        const string english = "The Lord of the Rings: The Return of the King";
        GivenCatalogue((Movie(122, "Le Seigneur des anneaux : Le Retour du roi", "2003", english), english));

        var resolution = await ResolveAsync("The Return", "2003");

        Assert.Null(resolution.Confident);
        Assert.Equal(122, Assert.Single(resolution.Pending!.Candidates).TmdbId);
    }

    [Fact]
    public async Task ResolveAsync_SeriesWithTheSameEnglishTitle_StillAsks()
    {
        GivenCatalogue((new TmdbSearchItem(7, MovieMediaType.Tv, "L'Étranger", "1991", null, 7.0, "Agantuk"), "The Stranger"));

        Assert.Null((await ResolveAsync("The Stranger", "1991")).Confident);
    }

    [Fact]
    public async Task ResolveAsync_EnglishTitleOutOfReach_StillAsks()
    {
        GivenCatalogue(
            (Movie(1, "La Source", "1960", "Jungfrukällan"), null),
            (Movie(2, "Le Printemps", "1960", "Våren"), null));
        _tmdb
            .Setup(t => t.GetDetailsAsync(2, MovieMediaType.Movie, CatalogLanguage.English, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("down"));

        var resolution = await ResolveAsync("The Virgin Spring", "1960");

        Assert.Null(resolution.Confident);
        Assert.Equal(2, resolution.Pending!.Candidates.Count);
    }

    [Fact]
    public async Task ResolveAsync_TitleAlreadyKnown_DoesNotLookForTheEnglishOne()
    {
        GivenCatalogue((Movie(5255, "Le Pôle express", "2004", "The Polar Express"), "The Polar Express"));

        Assert.Equal(5255, (await ResolveAsync("The Polar Express", "2004")).Confident?.Id);
        _tmdb.Verify(
            t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }
}
