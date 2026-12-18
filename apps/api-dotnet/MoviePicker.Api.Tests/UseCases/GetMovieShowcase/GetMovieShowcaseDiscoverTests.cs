using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.GetMovieShowcase;

public sealed class GetMovieShowcaseDiscoverTests
{
    private const int HorrorGenreId = 27;
    private const int ComedyGenreId = 35;
    private const int NetflixProviderId = 8;
    private const int ZombieKeywordId = 12_377;

    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly Mock<IMovieRepository> _movies = new();
    private readonly Mock<ISharedCache> _shared = new();
    private readonly MemoryCache _cache = new(new MemoryCacheOptions());
    private readonly List<TmdbDiscoveryCriteria> _asked = [];

    private static readonly DateTimeOffset Today = new(2026, 12, 18, 9, 0, 0, TimeSpan.Zero);

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    public GetMovieShowcaseDiscoverTests()
    {
        _tmdb.Setup(t => t.GetEnrichmentAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbMovieEnrichment(7.5, [], null, 120));
        _tmdb.Setup(t => t.DiscoverMoviesAsync(It.IsAny<TmdbDiscoveryCriteria>(), It.IsAny<int>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .Callback((TmdbDiscoveryCriteria criteria, int _, CatalogLanguage _, CancellationToken _) => _asked.Add(criteria))
            .ReturnsAsync(Items(30));
    }

    private GetMovieShowcaseHandler Build() =>
        new(
            _tmdb.Object,
            _movies.Object,
            new SharedCacheReadThrough(_cache, _shared.Object, new SingleFlight()),
            Options.Create(new MoviePickerOptions { TmdbApiKey = "key" }),
            new FixedClock(Today));

    private static List<TmdbSearchItem> Items(int count) =>
        Enumerable.Range(1, count)
            .Select(i => new TmdbSearchItem(i, MovieMediaType.Movie, $"Film {i}", "2024", null, 7.5))
            .ToList();

    private static MovieShowcaseQuery Discover(
        IReadOnlyList<int>? genreIds = null,
        string? theme = null,
        string? provider = null,
        string? decade = null,
        bool recent = false,
        string? sort = null) =>
        new(MovieShowcaseSections.Discover, Theme: theme, GenreIds: genreIds, Provider: provider)
        {
            Decade = decade,
            Recent = recent,
            Sort = sort,
        };

    private void GivenHandPickedFilmsFrom(Func<int, string> releaseDateOf) =>
        _tmdb.Setup(t => t.GetDetailsAsync(It.IsAny<int>(), MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, CatalogLanguage _, CancellationToken _) =>
                new TmdbMovieDetails(id, $"Film {id}", null, null, null, [], 120, [], [53], releaseDateOf(id)));

    [Fact]
    public async Task HandleAsync_GenreProviderAndDecade_AsksTmdbForAllThreeOnTheSubscriptionCatalog()
    {
        var result = await Build().HandleAsync(Discover(genreIds: [HorrorGenreId], provider: "netflix", decade: "1990"));

        Assert.Equal(MovieShowcaseSections.Discover, result.Section);
        Assert.Equal(30, result.Items.Count);
        var criteria = Assert.Single(_asked);
        Assert.Equal([HorrorGenreId], criteria.GenreIds);
        Assert.Equal([NetflixProviderId], criteria.WatchProviderIds);
        Assert.Equal("FR", criteria.WatchRegion);
        Assert.True(criteria.SubscriptionOnly);
        Assert.Equal(1990, criteria.YearFrom);
        Assert.Equal(1999, criteria.YearTo);
        Assert.Equal(MovieShowcaseCatalog.DiscoverVoteCountMin, criteria.VoteCountMin);
        _tmdb.Verify(
            t => t.DiscoverMoviesAsync(It.IsAny<TmdbDiscoveryCriteria>(), MovieShowcaseCatalog.DiscoverPages, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_NoFilter_AsksForThePopularFilmsAboveTheVoteFloor()
    {
        await Build().HandleAsync(Discover());

        var criteria = Assert.Single(_asked);
        Assert.Null(criteria.GenreIds);
        Assert.Null(criteria.WatchProviderIds);
        Assert.Equal(50, criteria.VoteCountMin);
    }

    [Theory]
    [InlineData("before-1970", null, 1969)]
    [InlineData("1970", 1970, 1979)]
    [InlineData("2020", 2020, 2029)]
    public async Task HandleAsync_Decade_BoundsTheReleaseYears(string decade, int? from, int? to)
    {
        await Build().HandleAsync(Discover(decade: decade));

        var criteria = Assert.Single(_asked);
        Assert.Equal(from, criteria.YearFrom);
        Assert.Equal(to, criteria.YearTo);
    }

    [Fact]
    public async Task HandleAsync_ThemeWithAGenre_TheThemeReplacesTheGenre()
    {
        var result = await Build().HandleAsync(Discover(genreIds: [ComedyGenreId], theme: "zombies"));

        Assert.Equal("zombies", result.Theme);
        var criteria = Assert.Single(_asked);
        Assert.Null(criteria.GenreIds);
        Assert.Equal([ZombieKeywordId], criteria.KeywordIds);
        Assert.Equal(300, criteria.VoteCountMin);
    }

    [Fact]
    public async Task HandleAsync_ThemeOnAProvider_KeepsTheThemeCriteriaOnThatCatalog()
    {
        await Build().HandleAsync(Discover(theme: "braquages", provider: "netflix"));

        var criteria = Assert.Single(_asked);
        Assert.Equal([80], criteria.GenreIds);
        Assert.Equal(6.5, criteria.VoteMin);
        Assert.Equal([NetflixProviderId], criteria.WatchProviderIds);
        Assert.True(criteria.SubscriptionOnly);
    }

    [Fact]
    public async Task HandleAsync_DecadeThemeInAnotherDecade_AnswersNothingWithoutAskingTmdb()
    {
        var result = await Build().HandleAsync(Discover(theme: "annees-80", decade: "1990"));

        Assert.Empty(result.Items);
        Assert.Empty(_asked);
    }

    [Fact]
    public async Task HandleAsync_DecadeThemeInItsDecade_KeepsTheThemeYears()
    {
        await Build().HandleAsync(Discover(theme: "annees-80", decade: "1980"));

        var criteria = Assert.Single(_asked);
        Assert.Equal(1980, criteria.YearFrom);
        Assert.Equal(1989, criteria.YearTo);
    }

    [Fact]
    public async Task HandleAsync_Recent_AsksForFilmsOutWithinTheLastYearWithALowerVoteFloor()
    {
        await Build().HandleAsync(Discover(provider: "canal-plus", recent: true));

        var criteria = Assert.Single(_asked);
        Assert.Equal(new DateOnly(2025, 12, 18), criteria.ReleasedFrom);
        Assert.Equal(MovieShowcaseCatalog.RecentVoteCountMin, criteria.VoteCountMin);
        Assert.Equal([381], criteria.WatchProviderIds);
    }

    [Fact]
    public async Task HandleAsync_Recent_AsksForNothingReleasedAfterToday()
    {
        await Build().HandleAsync(Discover(genreIds: [HorrorGenreId], recent: true));

        Assert.Equal(new DateOnly(2026, 12, 18), Assert.Single(_asked).ReleasedTo);
    }

    [Fact]
    public async Task HandleAsync_RecentAndTopRated_KeepsTheTopRatedVoteFloor()
    {
        await Build().HandleAsync(Discover(genreIds: [HorrorGenreId], recent: true, sort: "top-rated"));

        Assert.Equal(MovieShowcaseCatalog.TopRatedVoteCountMin, Assert.Single(_asked).VoteCountMin);
    }

    [Fact]
    public async Task HandleAsync_RecentWithAThemeFloor_KeepsTheThemeFloor()
    {
        await Build().HandleAsync(Discover(theme: "indetronables", recent: true));

        Assert.Equal(3_000, Assert.Single(_asked).VoteCountMin);
    }

    [Theory]
    [InlineData("1990", null)]
    [InlineData(null, "annees-80")]
    public async Task HandleAsync_RecentInAPastDecade_AnswersNothingWithoutAskingTmdb(string? decade, string? theme)
    {
        var result = await Build().HandleAsync(Discover(theme: theme, decade: decade, recent: true));

        Assert.Empty(result.Items);
        Assert.Empty(_asked);
    }

    [Fact]
    public async Task HandleAsync_RecentHandPickedTheme_AnswersNothingWithoutAskingTmdb()
    {
        GivenHandPickedFilmsFrom(_ => "2001-01-01");

        var result = await Build().HandleAsync(Discover(theme: "twist", recent: true));

        Assert.Empty(result.Items);
        _tmdb.Verify(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TopRatedHandPickedTheme_SortsTheFilmsByRating()
    {
        _tmdb.Setup(t => t.GetDetailsAsync(It.IsAny<int>(), MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, CatalogLanguage _, CancellationToken _) =>
                new TmdbMovieDetails(id, $"Film {id}", null, null, null, [], 120, [], [53], "2001-01-01", VoteAverage: id == 745 ? 9.1 : 7.0));

        var result = await Build().HandleAsync(Discover(theme: "twist", sort: "top-rated"));

        Assert.Equal(745, result.Items[0].Id);
    }

    [Fact]
    public async Task HandleAsync_HandPickedThemeOnAProviderWithAMissingEnrichment_IsNotSharedAsComplete()
    {
        GivenHandPickedFilmsFrom(_ => "2001-01-01");
        _tmdb.Setup(t => t.GetEnrichmentAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, string _, CatalogLanguage _, CancellationToken _) => id == 745
                ? null
                : new TmdbMovieEnrichment(8, [new TmdbWatchProviderOffer(NetflixProviderId, "Netflix", null, "flatrate")], null, 139));

        await Build().HandleAsync(Discover(theme: "twist", provider: "netflix"));

        _shared.Verify(
            s => s.SetAsync(It.IsAny<string>(), It.IsAny<IReadOnlyList<MovieShowcaseItemResponse>>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TopRated_SortsByRatingWithAHigherVoteFloor()
    {
        await Build().HandleAsync(Discover(genreIds: [HorrorGenreId], sort: "top-rated"));

        var criteria = Assert.Single(_asked);
        Assert.Equal("vote_average.desc", criteria.SortBy);
        Assert.Equal(MovieShowcaseCatalog.TopRatedVoteCountMin, criteria.VoteCountMin);
    }

    [Theory]
    [InlineData("1950", null)]
    [InlineData(null, "best")]
    public async Task HandleAsync_UnknownDecadeOrSort_Throws(string? decade, string? sort)
    {
        await Assert.ThrowsAsync<BadRequestException>(() => Build().HandleAsync(Discover(decade: decade, sort: sort)));
    }

    [Fact]
    public async Task HandleAsync_UnknownGenre_Throws()
    {
        await Assert.ThrowsAsync<BadRequestException>(() => Build().HandleAsync(Discover(genreIds: [4242])));
    }

    [Fact]
    public async Task HandleAsync_HandPickedThemeInADecade_KeepsTheFilmsOfThatDecade()
    {
        GivenHandPickedFilmsFrom(id => id == 550 ? "1999-10-15" : "2010-07-16");

        var result = await Build().HandleAsync(Discover(theme: "twist", decade: "1990"));

        Assert.Equal([550], result.Items.Select(item => item.Id));
    }

    [Fact]
    public async Task HandleAsync_HandPickedThemeOnAProvider_KeepsTheFilmsStreamingOnItBySubscription()
    {
        GivenHandPickedFilmsFrom(_ => "2001-01-01");
        _tmdb.Setup(t => t.GetEnrichmentAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, string _, CatalogLanguage _, CancellationToken _) => id switch
            {
                550 => new TmdbMovieEnrichment(8, [new TmdbWatchProviderOffer(NetflixProviderId, "Netflix", null, "flatrate")], null, 139),
                745 => new TmdbMovieEnrichment(8, [new TmdbWatchProviderOffer(NetflixProviderId, "Netflix", null, "rent")], null, 107),
                _ => new TmdbMovieEnrichment(8, [new TmdbWatchProviderOffer(119, "Prime Video", null, "flatrate")], null, 100),
            });

        var result = await Build().HandleAsync(Discover(theme: "twist", provider: "netflix"));

        Assert.Equal([550], result.Items.Select(item => item.Id));
    }

    [Fact]
    public async Task HandleAsync_TwoDecades_DoNotShareACacheEntry()
    {
        var handler = Build();
        await handler.HandleAsync(Discover(genreIds: [HorrorGenreId], decade: "1980"));
        await handler.HandleAsync(Discover(genreIds: [HorrorGenreId], decade: "1990"));
        await handler.HandleAsync(Discover(genreIds: [HorrorGenreId], decade: "1990"));
        await handler.HandleAsync(Discover(genreIds: [HorrorGenreId], decade: "2020", recent: true));
        await handler.HandleAsync(Discover(genreIds: [HorrorGenreId], decade: "2020", recent: true, sort: "top-rated"));
        await handler.HandleAsync(Discover(genreIds: [HorrorGenreId], decade: "1990", sort: "top-rated"));

        Assert.Equal(5, _asked.Count);
    }
}
