using System.Collections.Concurrent;
using System.Net;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Infrastructure.Tmdb;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Tmdb;

public sealed class TmdbMovieSearchCacheTests
{
    private const string InceptionResults =
        """{"results": [{"id": 27205, "media_type": "movie", "title": "Inception", "release_date": "2010-07-16", "vote_average": 8.8, "poster_path": "/i.jpg"}]}""";

    private const string NoResults = """{"results": []}""";

    private static readonly IOptions<MoviePickerOptions> Options =
        Microsoft.Extensions.Options.Options.Create(new MoviePickerOptions { TmdbApiKey = "key" });

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public ConcurrentQueue<Uri> Requests { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Enqueue(request.RequestUri!);
            return Task.FromResult(respond(request));
        }
    }

    private static RecordingHandler Answering(Func<HttpRequestMessage, string> body) =>
        new(request => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body(request)) });

    private static RecordingHandler SearchAnswers() =>
        Answering(request => request.RequestUri!.AbsolutePath.Contains("/search/movie") || request.RequestUri.AbsolutePath.Contains("/search/multi")
            ? InceptionResults
            : NoResults);

    private static string OffersOf(string provider) =>
        """{"vote_average": 8.4, "watch/providers": {"results": {"FR": {"flatrate": [{"logo_path": "/l.png", "provider_id": 8, "provider_name": "PROVIDER"}]}}}}"""
            .Replace("PROVIDER", provider, StringComparison.Ordinal);

    private static TmdbMovieSearch CreateSut(HttpMessageHandler handler, ISharedCache? shared = null) =>
        new(
            new HttpClient(handler),
            Options,
            new MemoryCache(new MemoryCacheOptions()),
            shared ?? new InMemorySharedCache(),
            new SingleFlight(),
            NullLogger<TmdbMovieSearch>.Instance);

    [Fact]
    public async Task SearchAsync_SameQueryTwice_AsksTmdbOnlyTheFirstTime()
    {
        var handler = SearchAnswers();
        var sut = CreateSut(handler);

        var first = await sut.SearchAsync("inception", false, CatalogLanguage.French);
        var callsAfterFirst = handler.Requests.Count;
        var second = await sut.SearchAsync("  Inception ", false, CatalogLanguage.French);

        Assert.True(callsAfterFirst > 0);
        Assert.Equal(callsAfterFirst, handler.Requests.Count);
        Assert.Equal(first.Select(item => item.Id), second.Select(item => item.Id));
    }

    [Fact]
    public async Task SearchAsync_AnotherInstanceSearchedFirst_ServesTheSharedResult()
    {
        var shared = new InMemorySharedCache();
        await CreateSut(SearchAnswers(), shared).SearchAsync("inception", false, CatalogLanguage.French);
        var handler = SearchAnswers();

        var result = await CreateSut(handler, shared).SearchAsync("inception", false, CatalogLanguage.French);

        Assert.Empty(handler.Requests);
        Assert.Equal(27205, Assert.Single(result).Id);
    }

    [Fact]
    public async Task SearchAsync_DifferentLanguageSeriesOrFilters_AreSearchedSeparately()
    {
        var handler = SearchAnswers();
        var sut = CreateSut(handler);

        await sut.SearchAsync("inception", false, CatalogLanguage.French);
        var afterFrench = handler.Requests.Count;
        await sut.SearchAsync("inception", false, CatalogLanguage.English);
        var afterEnglish = handler.Requests.Count;
        await sut.SearchAsync("inception", true, CatalogLanguage.English);
        var afterSeries = handler.Requests.Count;
        await sut.SearchAsync("inception", true, CatalogLanguage.English, yearFrom: 2000);

        Assert.True(afterEnglish > afterFrench);
        Assert.True(afterSeries > afterEnglish);
        Assert.True(handler.Requests.Count > afterSeries);
    }

    [Fact]
    public async Task SearchAsync_TmdbFailed_IsAskedAgainNextTime()
    {
        var failing = new RecordingHandler(_ => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        var shared = new InMemorySharedCache();
        await Assert.ThrowsAnyAsync<HttpRequestException>(() => CreateSut(failing, shared).SearchAsync("inception", false, CatalogLanguage.French));
        var handler = SearchAnswers();

        var result = await CreateSut(handler, shared).SearchAsync("inception", false, CatalogLanguage.French);

        Assert.NotEmpty(handler.Requests);
        Assert.Equal(27205, Assert.Single(result).Id);
    }

    [Fact]
    public async Task SearchAsync_PersonLookupFailed_IsAskedAgainNextTime()
    {
        var personLookups = 0;
        var handler = new RecordingHandler(request =>
        {
            var path = request.RequestUri!.AbsolutePath;
            if (path.Contains("/search/person") && Interlocked.Increment(ref personLookups) == 1)
                return new HttpResponseMessage(HttpStatusCode.ServiceUnavailable);
            var body = path.Contains("/search/movie") ? InceptionResults : NoResults;
            return new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body) };
        });
        var sut = CreateSut(handler);

        await sut.SearchAsync("christopher nolan", false, CatalogLanguage.French);
        await sut.SearchAsync("christopher nolan", false, CatalogLanguage.French);

        Assert.Equal(2, personLookups);
    }

    [Fact]
    public async Task SearchAsync_StoresInTheSharedCacheOnlyWhileItIsLessThanHalfFull()
    {
        var shared = new CapacityRecordingSharedCache();

        await CreateSut(SearchAnswers(), shared).SearchAsync("inception", false, CatalogLanguage.French);
        await CreateSut(SearchAnswers(), shared).SearchTitlesAsync("inception", true, CatalogLanguage.French, 2009, 2011);

        Assert.Equal([5_000L, 5_000L], shared.Capacities);
    }

    private sealed class CapacityRecordingSharedCache : ISharedCache
    {
        private readonly InMemorySharedCache _inner = new();

        public ConcurrentQueue<long> Capacities { get; } = new();

        public ConcurrentQueue<int> BatchSizes { get; } = new();

        public Task<SharedCacheEntry<T>?> TryGetAsync<T>(string key, CancellationToken ct = default) =>
            _inner.TryGetAsync<T>(key, ct);

        public Task<IReadOnlyDictionary<string, SharedCacheEntry<T>>> TryGetManyAsync<T>(
            IReadOnlyCollection<string> keys,
            CancellationToken ct = default) =>
            _inner.TryGetManyAsync<T>(keys, ct);

        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken ct = default) =>
            _inner.SetAsync(key, value, ttl, ct);

        public Task SetWithinCapacityAsync<T>(string key, T value, TimeSpan ttl, long maxEntries, CancellationToken ct = default)
        {
            Capacities.Enqueue(maxEntries);
            return _inner.SetWithinCapacityAsync(key, value, ttl, maxEntries, ct);
        }

        public Task SetManyWithinCapacityAsync<T>(
            IReadOnlyDictionary<string, T> values,
            TimeSpan ttl,
            long maxEntries,
            CancellationToken ct = default)
        {
            BatchSizes.Enqueue(values.Count);
            return _inner.SetManyWithinCapacityAsync(values, ttl, maxEntries, ct);
        }
    }

    [Fact]
    public async Task SearchTitlesAsync_SameTitleAndYearsTwice_AsksTmdbOnce()
    {
        var shared = new InMemorySharedCache();
        var firstHandler = SearchAnswers();
        await CreateSut(firstHandler, shared).SearchTitlesAsync("Inception", true, CatalogLanguage.French, 2009, 2011);
        var handler = SearchAnswers();
        var sut = CreateSut(handler, shared);

        var again = await sut.SearchTitlesAsync("inception", true, CatalogLanguage.French, 2009, 2011);
        await sut.SearchTitlesAsync("inception", true, CatalogLanguage.French, 1990, 1992);

        Assert.Single(firstHandler.Requests);
        Assert.Equal(27205, Assert.Single(again).Id);
        Assert.Single(handler.Requests);
    }

    [Fact]
    public async Task RefreshEnrichmentsAsync_AlreadyCached_AsksTmdbAgainAndStoresTheNewOffers()
    {
        var shared = new InMemorySharedCache();
        var provider = "Netflix";
        var handler = Answering(_ => OffersOf(provider));
        var sut = CreateSut(handler, shared);
        await sut.GetEnrichmentAsync(550, MovieMediaType.Movie, "FR", CatalogLanguage.French);
        provider = "Canal+";

        var refreshed = await sut.RefreshEnrichmentsAsync([(550, MovieMediaType.Movie)], "FR", CatalogLanguage.French);
        var readLater = await CreateSut(Answering(_ => NoResults), shared)
            .GetEnrichmentAsync(550, MovieMediaType.Movie, "FR", CatalogLanguage.French);
        var readHere = await sut.GetEnrichmentAsync(550, MovieMediaType.Movie, "FR", CatalogLanguage.French);

        Assert.Equal(2, handler.Requests.Count);
        Assert.Equal("Canal+", Assert.Single(refreshed[(550, MovieMediaType.Movie)]!.WatchProviders).ProviderName);
        Assert.Equal("Canal+", Assert.Single(readLater!.WatchProviders).ProviderName);
        Assert.Equal("Canal+", Assert.Single(readHere!.WatchProviders).ProviderName);
    }

    private static readonly (int, MovieMediaType)[] ThreeFilms =
        [(550, MovieMediaType.Movie), (680, MovieMediaType.Movie), (949, MovieMediaType.Movie)];

    [Fact]
    public async Task GetEnrichmentsAsync_SeveralUnknownFilms_AreStoredInOneWrite()
    {
        var shared = new CapacityRecordingSharedCache();
        await CreateSut(Answering(_ => OffersOf("Netflix")), shared).GetEnrichmentsAsync(ThreeFilms, "FR", CatalogLanguage.French);
        var handler = Answering(_ => NoResults);

        var elsewhere = await CreateSut(handler, shared).GetEnrichmentsAsync(ThreeFilms, "FR", CatalogLanguage.French);

        Assert.Equal([3], shared.BatchSizes);
        Assert.Empty(shared.Capacities);
        Assert.Empty(handler.Requests);
        Assert.All(ThreeFilms, film => Assert.Equal(8.4, elsewhere[film]!.VoteAverage));
    }

    [Fact]
    public async Task GetEnrichmentsAsync_OneFilmFails_StoresOnlyTheOthers()
    {
        var shared = new CapacityRecordingSharedCache();
        var handler = new RecordingHandler(request => request.RequestUri!.AbsolutePath.EndsWith("/680", StringComparison.Ordinal)
            ? new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)
            : new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(OffersOf("Netflix")) });

        var found = await CreateSut(handler, shared).GetEnrichmentsAsync(ThreeFilms, "FR", CatalogLanguage.French);

        Assert.Equal([2], shared.BatchSizes);
        Assert.Null(found[(680, MovieMediaType.Movie)]);
    }

    [Fact]
    public async Task RefreshEnrichmentsAsync_SeveralFilms_AreStoredInOneWrite()
    {
        var shared = new CapacityRecordingSharedCache();

        await CreateSut(Answering(_ => OffersOf("Netflix")), shared).RefreshEnrichmentsAsync(ThreeFilms, "FR", CatalogLanguage.French);

        Assert.Equal([3], shared.BatchSizes);
        Assert.Empty(shared.Capacities);
    }

    [Fact]
    public async Task RefreshEnrichmentsAsync_TmdbDown_KeepsTheOffersAlreadyKnown()
    {
        var shared = new InMemorySharedCache();
        var down = false;
        var handler = new RecordingHandler(_ => down
            ? new HttpResponseMessage(HttpStatusCode.ServiceUnavailable)
            : new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(OffersOf("Netflix"))
            });
        var sut = CreateSut(handler, shared);
        await sut.GetEnrichmentAsync(550, MovieMediaType.Movie, "FR", CatalogLanguage.French);
        down = true;

        var refreshed = await sut.RefreshEnrichmentsAsync([(550, MovieMediaType.Movie)], "FR", CatalogLanguage.French);
        var readLater = await sut.GetEnrichmentAsync(550, MovieMediaType.Movie, "FR", CatalogLanguage.French);

        Assert.False(refreshed.ContainsKey((550, MovieMediaType.Movie)));
        Assert.Equal("Netflix", Assert.Single(readLater!.WatchProviders).ProviderName);
    }

    [Fact]
    public void EnrichmentsAreKeptTwoDaysByDefault()
    {
        Assert.Equal(48, new MoviePickerOptions().TmdbEnrichmentCacheHours);
    }

    [Fact]
    public async Task SearchAndEnrichmentLookups_AreRecordedAsCacheHitsOrMisses()
    {
        using var recorder = new MoviePicker.Api.Tests.Application.CacheLookupRecorder();
        var query = "recorded " + Guid.NewGuid().ToString("N");
        var sut = CreateSut(SearchAnswers());
        var tmdbId = Random.Shared.Next(1_000_000, 9_000_000);
        var enrichments = CreateSut(Answering(_ => OffersOf("Netflix")));

        await sut.SearchAsync(query, false, CatalogLanguage.French);
        await sut.SearchAsync(query, false, CatalogLanguage.French);
        await enrichments.GetEnrichmentsAsync([(tmdbId, MovieMediaType.Movie)], "FR", CatalogLanguage.French);
        await enrichments.GetEnrichmentsAsync([(tmdbId, MovieMediaType.Movie)], "FR", CatalogLanguage.French);

        Assert.Equal([false, true], recorder.HitsContaining(query));
        Assert.Equal([false, true], recorder.HitsContaining($"tmdb-enrich-v5:movie:FR:fr-FR:{tmdbId}"));
    }
}
