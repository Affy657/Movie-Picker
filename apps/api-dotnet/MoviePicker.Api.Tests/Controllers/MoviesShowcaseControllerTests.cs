using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class MoviesShowcaseControllerTests
{
    private readonly Mock<IGetMovieShowcaseHandler> _showcase = new();
    private readonly Mock<IGetMovieCollectionsHandler> _collections = new();
    private readonly MoviesShowcaseController _controller = new MoviesShowcaseController().WithContext();

    private MovieShowcaseQuery? _captured;

    private void CaptureQuery()
    {
        _showcase
            .Setup(h => h.HandleAsync(It.IsAny<MovieShowcaseQuery>(), It.IsAny<CancellationToken>()))
            .Callback((MovieShowcaseQuery q, CancellationToken _) => _captured = q)
            .ReturnsAsync(new MovieShowcaseListResponse { Items = [] });
    }

    private Task<IActionResult> GetShowcaseAsync(
        string? section = null,
        string? theme = null,
        string? genreIds = null,
        int? collectionId = null,
        string? provider = null,
        int? seedTmdbId = null,
        MovieMediaType? seedMediaType = null,
        int? personId = null,
        string? decade = null,
        bool? recent = null,
        string? sort = null) =>
        _controller.GetShowcase(
            section, theme, genreIds, collectionId, provider, seedTmdbId, seedMediaType, personId, decade, recent, sort, CatalogLanguage.English, _showcase.Object, CancellationToken.None);

    [Fact]
    public async Task GetShowcase_Discover_PassesTheDecadeRecencyAndSortToTheHandler()
    {
        CaptureQuery();

        await GetShowcaseAsync(section: "discover", genreIds: "27", provider: "netflix", decade: "1990", recent: true, sort: "top-rated");

        Assert.Equal(MovieShowcaseSections.Discover, _captured!.Section);
        Assert.Equal([27], _captured.GenreIds);
        Assert.Equal("netflix", _captured.Provider);
        Assert.Equal("1990", _captured.Decade);
        Assert.True(_captured.Recent);
        Assert.Equal("top-rated", _captured.Sort);
    }

    [Fact]
    public async Task GetShowcase_WithoutSection_FallsBackToTrending()
    {
        CaptureQuery();

        var result = await GetShowcaseAsync();

        Assert.IsType<OkObjectResult>(result);
        Assert.Equal(MovieShowcaseSections.Trending, _captured!.Section);
        Assert.Equal(MovieMediaType.Movie, _captured.SeedMediaType);
    }

    [Fact]
    public async Task GetShowcase_ForwardsEveryQueryParameter()
    {
        CaptureQuery();

        await GetShowcaseAsync(
            section: MovieShowcaseSections.Theme,
            theme: "frissons",
            collectionId: 10,
            provider: "netflix",
            seedTmdbId: 27_205,
            seedMediaType: MovieMediaType.Tv,
            personId: 525);

        Assert.Equal(MovieShowcaseSections.Theme, _captured!.Section);
        Assert.Equal("frissons", _captured.Theme);
        Assert.Equal(10, _captured.CollectionId);
        Assert.Equal("netflix", _captured.Provider);
        Assert.Equal(27_205, _captured.SeedTmdbId);
        Assert.Equal(MovieMediaType.Tv, _captured.SeedMediaType);
        Assert.Equal(525, _captured.PersonId);
    }

    [Theory]
    [InlineData("28,18", new[] { 28, 18 })]
    [InlineData(" 28 , 18 ", new[] { 28, 18 })]
    [InlineData("28,abc,18", new[] { 28, 18 })]
    [InlineData("0,-3,28", new[] { 28 })]
    public async Task GetShowcase_ParsesGenreIds(string raw, int[] expected)
    {
        CaptureQuery();

        await GetShowcaseAsync(genreIds: raw);

        Assert.Equal(expected, _captured!.GenreIds);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task GetShowcase_WithoutGenreIds_SendsAnEmptyList(string? raw)
    {
        CaptureQuery();

        await GetShowcaseAsync(genreIds: raw);

        Assert.Empty(_captured!.GenreIds!);
    }

    [Fact]
    public async Task GetShowcase_ReturnsTheHandlerPayload()
    {
        var payload = new MovieShowcaseListResponse
        {
            Section = MovieShowcaseSections.Trending,
            Items = [new MovieShowcaseItemResponse { Id = 27_205, Title = "Inception" }],
        };
        _showcase
            .Setup(h => h.HandleAsync(It.IsAny<MovieShowcaseQuery>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(payload);

        var result = await GetShowcaseAsync();

        Assert.Same(payload, Assert.IsType<OkObjectResult>(result).Value);
    }

    [Fact]
    public async Task GetCollections_ReturnsTheHandlerPayload()
    {
        var payload = new MovieCollectionListResponse { Items = [] };
        _collections
            .Setup(h => h.HandleAsync(CatalogLanguage.English, It.IsAny<CancellationToken>()))
            .ReturnsAsync(payload);

        var result = await _controller.GetCollections(CatalogLanguage.English, _collections.Object, CancellationToken.None);

        Assert.Same(payload, Assert.IsType<OkObjectResult>(result).Value);
    }

    [Fact]
    public async Task GetShowcaseThemes_ReturnsTheHandlerPayloadForTheBrowserToCache()
    {
        var payload = new MovieShowcaseThemeListResponse
        {
            Items = [new MovieShowcaseThemeResponse { Theme = "frissons", Posters = [new MovieShowcasePosterResponse { Title = "Alien", PosterPath = "/alien.jpg" }] }],
        };
        var themes = new Mock<IGetMovieShowcaseThemesHandler>();
        themes.Setup(h => h.HandleAsync(CatalogLanguage.English, It.IsAny<CancellationToken>())).ReturnsAsync(payload);

        var result = await _controller.GetShowcaseThemes(CatalogLanguage.English, themes.Object, CancellationToken.None);

        Assert.Same(payload, Assert.IsType<OkObjectResult>(result).Value);
        Assert.Equal("public, max-age=300, stale-while-revalidate=3600", _controller.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task GetShowcaseThemes_KeepsAnIncompleteListOnlyBriefly()
    {
        var payload = new MovieShowcaseThemeListResponse
        {
            IsComplete = false,
            Items = [new MovieShowcaseThemeResponse { Theme = "frissons", Posters = [new MovieShowcasePosterResponse { Title = "Alien", PosterPath = "/alien.jpg" }] }],
        };
        var themes = new Mock<IGetMovieShowcaseThemesHandler>();
        themes.Setup(h => h.HandleAsync(CatalogLanguage.English, It.IsAny<CancellationToken>())).ReturnsAsync(payload);

        await _controller.GetShowcaseThemes(CatalogLanguage.English, themes.Object, CancellationToken.None);

        Assert.Equal("public, max-age=60", _controller.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task PublicEndpoints_LetTheBrowserCacheTheResponse()
    {
        CaptureQuery();
        _collections
            .Setup(h => h.HandleAsync(CatalogLanguage.English, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieCollectionListResponse { Items = [] });

        await GetShowcaseAsync();
        var showcaseHeader = _controller.Response.Headers.CacheControl.ToString();
        await _controller.GetCollections(CatalogLanguage.English, _collections.Object, CancellationToken.None);

        Assert.Equal("public, max-age=300, stale-while-revalidate=3600", showcaseHeader);
        Assert.Equal("public, max-age=300, stale-while-revalidate=3600", _controller.Response.Headers.CacheControl.ToString());
    }

    [Fact]
    public async Task GetShowcase_ForwardsTheInterfaceLanguage()
    {
        CaptureQuery();

        await GetShowcaseAsync(section: MovieShowcaseSections.Trending);

        Assert.Equal(CatalogLanguage.English, _captured!.Language);
    }
}
