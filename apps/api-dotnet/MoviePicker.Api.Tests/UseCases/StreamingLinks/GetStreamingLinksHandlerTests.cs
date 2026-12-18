using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.StreamingLinks;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.StreamingLinks;

public sealed class GetStreamingLinksHandlerTests
{
    private const int TmdbId = 346698;
    private const string HboUrl = "https://play.hbomax.com/movie/abc";
    private const string CanalUrl = "https://www.canalplus.com/cinema/barbie/h/1_50001";

    private readonly Mock<IStreamingLinkSource> _source = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly Mock<ISharedCache> _shared = new();
    private readonly MemoryCache _memory = new(new MemoryCacheOptions());

    public GetStreamingLinksHandlerTests() => TmdbLists([new TmdbWatchProviderOffer(1899, "HBO Max", null, "flatrate")]);

    private GetStreamingLinksHandler Build() =>
        new(
            _source.Object,
            _tmdb.Object,
            Options.Create(new MoviePickerOptions()),
            new SharedCacheReadThrough(_memory, _shared.Object, new SingleFlight()));

    private void TmdbLists(IReadOnlyList<TmdbWatchProviderOffer>? providers) =>
        _tmdb.Setup(t => t.GetEnrichmentAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), "FR", CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync(providers is null ? null : new TmdbMovieEnrichment(7.0, providers, null, 120));

    private void SourceAnswers(IReadOnlyList<StreamingOffer>? offers) =>
        _source.Setup(s => s.FindAsync(TmdbId, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(offers);

    [Fact]
    public async Task HandleAsync_GivesTheDirectLinksAndBundles()
    {
        SourceAnswers(
            [
                new StreamingOffer("hbo", StreamingOfferKind.Subscription, HboUrl, null, null, null),
                new StreamingOffer("apple", StreamingOfferKind.Rent, "https://tv.apple.com/r", null, 3.99m, "EUR"),
                new StreamingOffer("canalplus", StreamingOfferKind.Addon, CanalUrl, "hbomax", null, null),
            ]);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Collection(
            response.Links,
            link =>
            {
                Assert.Equal(2, link.ProviderId);
                Assert.Equal(StreamingAccess.Rent, link.Access);
                Assert.Equal("https://tv.apple.com/r", link.Url);
                Assert.Equal(3.99m, link.Price);
                Assert.Equal("EUR", link.Currency);
            },
            link =>
            {
                Assert.Equal(1899, link.ProviderId);
                Assert.Equal(StreamingAccess.Flatrate, link.Access);
                Assert.Null(link.Price);
                Assert.Null(link.Currency);
            });
        var bundle = Assert.Single(response.Bundles);
        Assert.Equal(381, bundle.HostProviderId);
        Assert.Equal("Canal+", bundle.HostName);
        Assert.Equal("https://image.tmdb.org/t/p/w45/gliWKhLJVdm7QwL1braBCRko5dx.png", bundle.HostLogoPath);
        Assert.Equal(1899, bundle.IncludedProviderId);
        Assert.Equal("HBO Max", bundle.IncludedName);
        Assert.Equal(CanalUrl, bundle.Url);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheAnswerForADay()
    {
        SourceAnswers([new StreamingOffer("hbo", StreamingOfferKind.Subscription, HboUrl, null, null, null)]);

        await Build().HandleAsync(TmdbId, MovieMediaType.Movie);
        await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        _source.Verify(s => s.FindAsync(TmdbId, MovieMediaType.Movie, It.IsAny<CancellationToken>()), Times.Once);
        _shared.Verify(c => c.SetAsync(
            "streaming-links-v1:movie:346698",
            It.IsAny<StreamingLinksResponse>(),
            TimeSpan.FromDays(1),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_TitleWithoutOffer_IsKeptToo()
    {
        SourceAnswers([]);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Empty(response.Links);
        Assert.Empty(response.Bundles);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<StreamingLinksResponse>(), TimeSpan.FromDays(1), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_SourceUnavailable_GivesNothingAndIsNotShared()
    {
        SourceAnswers(null);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Empty(response.Links);
        Assert.Empty(response.Bundles);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<StreamingLinksResponse>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_SeriesAndFilmsAreKeptApart()
    {
        _source.Setup(s => s.FindAsync(TmdbId, MovieMediaType.Tv, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new StreamingOffer("netflix", StreamingOfferKind.Subscription, "https://www.netflix.com/title/1", null, null, null)]);
        SourceAnswers([new StreamingOffer("hbo", StreamingOfferKind.Subscription, HboUrl, null, null, null)]);

        var series = await Build().HandleAsync(TmdbId, MovieMediaType.Tv);
        var film = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Equal(8, series.Links[0].ProviderId);
        Assert.Equal(1899, film.Links[0].ProviderId);
    }

    [Fact]
    public async Task HandleAsync_TitleTmdbListsNowhere_NeverSpendsACallAndIsKept()
    {
        TmdbLists([]);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Empty(response.Links);
        _source.Verify(s => s.FindAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>()), Times.Never);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<StreamingLinksResponse>(), TimeSpan.FromDays(1), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_TmdbUnavailable_NeverSpendsACallAndIsNotShared()
    {
        TmdbLists(null);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Empty(response.Links);
        _source.Verify(s => s.FindAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>()), Times.Never);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<StreamingLinksResponse>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
