using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Application.UseCases.LetterboxdTop;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.GetMovieShowcase;

public sealed class CatalogWarmPassTests
{
    private readonly Mock<IGetMovieShowcaseHandler> _showcase = new();
    private readonly Mock<IGetMovieCollectionsHandler> _collections = new();
    private readonly Mock<ILetterboxdTopRefresher> _letterboxdTop = new();

    private static int WholeCatalog => 2 * (CatalogWarmPass.CatalogQueries(CatalogLanguage.French).Count + 1);

    private CatalogWarmPass Build() =>
        new(_showcase.Object, _collections.Object, _letterboxdTop.Object, NullLogger<CatalogWarmPass>.Instance);

    private void CatalogRefreshes()
    {
        _showcase.Setup(s => s.RefreshAsync(It.IsAny<MovieShowcaseQuery>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _collections.Setup(c => c.RefreshAsync(It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
    }

    [Theory]
    [InlineData(LetterboxdTopRefreshOutcome.Published, 1, 0)]
    [InlineData(LetterboxdTopRefreshOutcome.Failed, 0, 0)]
    [InlineData(LetterboxdTopRefreshOutcome.Fresh, 0, 0)]
    [InlineData(LetterboxdTopRefreshOutcome.Pending, 0, 0)]
    [InlineData(LetterboxdTopRefreshOutcome.Skipped, 0, 0)]
    public async Task RunAsync_RefreshesTheLetterboxdTopOnTheSchedule(
        LetterboxdTopRefreshOutcome outcome,
        int extraRefreshed,
        int failed)
    {
        CatalogRefreshes();
        _letterboxdTop
            .Setup(t => t.RefreshAsync(LetterboxdTopRefreshTrigger.Schedule, It.IsAny<CancellationToken>()))
            .ReturnsAsync(outcome);

        var result = await Build().RunAsync();

        Assert.Equal(new CatalogWarmPassResult(WholeCatalog + extraRefreshed, failed), result);
    }

    [Fact]
    public void CatalogQueries_CoverTheHomeSectionsEveryThemeAndEveryPlatform()
    {
        var queries = CatalogWarmPass.CatalogQueries(CatalogLanguage.French);

        Assert.Contains(queries, q => q.Section == MovieShowcaseSections.Trending);
        Assert.Contains(queries, q => q.Section == MovieShowcaseSections.NowPlaying);
        Assert.Contains(queries, q => q.Section == MovieShowcaseSections.MostProposed);
        Assert.Equal(MovieShowcaseCatalog.ThemeKeys.Count, queries.Count(q => q.Section == MovieShowcaseSections.Theme));
        Assert.Equal(MovieShowcaseCatalog.ProviderKeys.Count, queries.Count(q => q.Section == MovieShowcaseSections.Provider));
    }

    [Fact]
    public void CatalogQueries_CoverTheGenresTheHomePutsForward()
    {
        var genres = CatalogWarmPass.CatalogQueries(CatalogLanguage.French)
            .Where(q => q is { Section: MovieShowcaseSections.Trending, GenreIds.Count: > 0 })
            .Select(q => Assert.Single(q.GenreIds!));

        Assert.Equal([28, 35, 53, 18, 27, 16], genres);
    }

    [Fact]
    public async Task RunAsync_RefreshesEverySectionAndTheCollections()
    {
        _showcase.Setup(s => s.RefreshAsync(It.IsAny<MovieShowcaseQuery>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _collections.Setup(c => c.RefreshAsync(It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var result = await Build().RunAsync();

        Assert.Equal(new CatalogWarmPassResult(WholeCatalog, 0), result);
    }

    [Theory]
    [InlineData(CatalogLanguage.French)]
    [InlineData(CatalogLanguage.English)]
    public async Task RunAsync_WarmsTheThemesAndTheCollectionsInEachLanguageOfTheSite(CatalogLanguage language)
    {
        CatalogRefreshes();

        await Build().RunAsync();

        foreach (var theme in MovieShowcaseCatalog.ThemeKeys)
            _showcase.Verify(
                s => s.RefreshAsync(It.Is<MovieShowcaseQuery>(q => q.Theme == theme && q.Language == language), It.IsAny<CancellationToken>()),
                Times.Once);
        _collections.Verify(c => c.RefreshAsync(language, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RunAsync_ASectionKeptItsOlderSnapshot_IsReportedAsFailed()
    {
        _showcase.Setup(s => s.RefreshAsync(It.IsAny<MovieShowcaseQuery>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _showcase.Setup(s => s.RefreshAsync(It.Is<MovieShowcaseQuery>(q => q.Section == MovieShowcaseSections.NowPlaying), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);
        _collections.Setup(c => c.RefreshAsync(It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);

        var result = await Build().RunAsync();

        Assert.Equal(4, result.Failed);
    }
}
