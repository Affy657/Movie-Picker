using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdTop;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdTop;

public sealed class LetterboxdTopRefresherTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 11, 18, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset ListUpdatedAt = new(2026, 12, 7, 15, 44, 19, TimeSpan.Zero);

    private readonly FakeTopSource _source = new();
    private readonly InMemoryLetterboxdTopRepository _repository = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly RecordingSharedQuota _quota = new();
    private readonly MovableClock _clock = new(Now);
    private readonly MoviePickerOptions _options = new() { TmdbReadAccessToken = "token" };

    public LetterboxdTopRefresherTests()
    {
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, CatalogLanguage language, CancellationToken _) => Details(id, language));
    }

    private LetterboxdTopRefresher Build() =>
        new(_source, _repository, _tmdb.Object, new PassThroughPosters(), _quota, Options.Create(_options), _clock, NullLogger<LetterboxdTopRefresher>.Instance);

    private static TmdbMovieDetails Details(int id, CatalogLanguage language) => new(
        id,
        language == CatalogLanguage.French ? $"Titre {id}" : $"Title {id}",
        Overview: null,
        Tagline: null,
        Director: null,
        Cast: [],
        Runtime: 120,
        Genres: ["Drame"],
        GenreIds: [18],
        ReleaseDate: "1962-09-16",
        VoteAverage: 8.6,
        PosterUrl: language == CatalogLanguage.French ? $"https://image.tmdb.org/t/p/w500/fr-{id}.jpg" : $"https://image.tmdb.org/t/p/w500/en-{id}.jpg");

    private void ListingOf(params string[] slugs) =>
        _source.Listing = new LetterboxdTopListing(ListUpdatedAt, [.. slugs.Select((slug, index) => new LetterboxdListedFilm(index + 1, slug))]);

    [Fact]
    public async Task RefreshIfStaleAsync_EveryFilmFound_PublishesTheRankingWithBothLanguages()
    {
        ListingOf("harakiri", "come-and-see");
        _source.Movies["harakiri"] = 14537;
        _source.Movies["come-and-see"] = 25237;

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, outcome);
        var ranking = await _repository.GetRankingAsync();
        Assert.NotNull(ranking);
        Assert.Equal(ListUpdatedAt, ranking.ListUpdatedAt);
        Assert.Equal(Now, ranking.RefreshedAt);
        Assert.Equal([(1, "harakiri", 14537), (2, "come-and-see", 25237)], ranking.Entries.Select(e => (e.Rank, e.Slug, e.Film.TmdbId)));
        var first = ranking.Entries[0].Film;
        Assert.Equal(new LetterboxdTopTitle("Titre 14537", "https://image.tmdb.org/t/p/w500/fr-14537.jpg"), first.French);
        Assert.Equal(new LetterboxdTopTitle("Title 14537", "https://image.tmdb.org/t/p/w500/en-14537.jpg"), first.English);
        Assert.Equal("1962", first.Year);
        Assert.Equal(120, first.RuntimeMinutes);
        Assert.Equal([18], first.GenreIds);
        Assert.Equal(8.6, first.VoteAverage);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_FilmThatIsNotAMovie_IsLeftOutButKeepsTheOthersInPlace()
    {
        ListingOf("harakiri", "a-mini-series", "come-and-see");
        _source.Movies["harakiri"] = 14537;
        _source.Movies["come-and-see"] = 25237;

        await Build().RefreshIfStaleAsync(filmBudget: 10);

        var ranking = await _repository.GetRankingAsync();
        Assert.Equal([(1, "harakiri"), (3, "come-and-see")], ranking!.Entries.Select(e => (e.Rank, e.Slug)));
    }

    [Fact]
    public async Task RefreshIfStaleAsync_BudgetSmallerThanTheNewFilms_KeepsWhatItFoundAndPublishesNothingYet()
    {
        ListingOf("harakiri", "come-and-see", "ikiru");
        _source.Movies["harakiri"] = 14537;
        _source.Movies["come-and-see"] = 25237;
        _source.Movies["ikiru"] = 3782;

        var first = await Build().RefreshIfStaleAsync(filmBudget: 2);

        Assert.Equal(LetterboxdTopRefreshOutcome.Pending, first);
        Assert.Null(await _repository.GetRankingAsync());
        Assert.Equal(["come-and-see", "harakiri"], _source.LookedUp.Order(StringComparer.Ordinal));

        _clock.Advance(TimeSpan.FromMinutes(11));
        var second = await Build().RefreshIfStaleAsync(filmBudget: 2);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, second);
        Assert.Equal(["come-and-see", "harakiri", "ikiru"], _source.LookedUp.Order(StringComparer.Ordinal));
        Assert.Equal(3, (await _repository.GetRankingAsync())!.Entries.Count);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_LetterboxdUnreadable_KeepsTheLastRanking()
    {
        var kept = new LetterboxdTopRanking(ListUpdatedAt, Now.AddDays(-2), []);
        await _repository.SaveRankingAsync(kept);
        _source.Listing = null;

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Failed, outcome);
        Assert.Same(kept, await _repository.GetRankingAsync());
    }

    [Fact]
    public async Task RefreshIfStaleAsync_FilmPageUnavailable_PublishesNothingAndRetriesItLater()
    {
        ListingOf("harakiri", "come-and-see");
        _source.Movies["harakiri"] = 14537;

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Pending, outcome);
        Assert.Null(await _repository.GetRankingAsync());
        Assert.Equal(1, _repository.FilmWrites);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_RankingRefreshedLessThanADayAgo_DoesNotReadLetterboxd()
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddHours(-23), []));

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Fresh, outcome);
        Assert.Equal(0, _source.ListingReads);
        Assert.Empty(_quota.Calls);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_AnotherAttemptUnderWay_DoesNotReadLetterboxd()
    {
        _quota.Allows = false;

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Skipped, outcome);
        Assert.Equal(0, _source.ListingReads);
        var call = Assert.Single(_quota.Calls);
        Assert.Equal((1, TimeSpan.FromMinutes(10)), (call.Limit, call.Window));
    }

    [Fact]
    public async Task RefreshIfStaleAsync_WithoutTmdb_DoesNotReadLetterboxd()
    {
        _options.TmdbReadAccessToken = null;

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Skipped, outcome);
        Assert.Equal(0, _source.ListingReads);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_KnownFilms_AreNotLookedUpAgain()
    {
        await _repository.SaveFilmAsync(new LetterboxdFilmRecord("harakiri", new LetterboxdTopFilm { TmdbId = 14537 }, Now.AddDays(-3)));
        ListingOf("harakiri", "ikiru");
        _source.Movies["ikiru"] = 3782;

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, outcome);
        Assert.Equal(["ikiru"], _source.LookedUp);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_FilmCheckedLongAgo_IsCheckedAgainButStaysPublishableIfThatFails()
    {
        var old = new LetterboxdFilmRecord("harakiri", new LetterboxdTopFilm { TmdbId = 14537 }, Now.AddDays(-31));
        await _repository.SaveFilmAsync(old);
        ListingOf("harakiri");

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, outcome);
        Assert.Equal(["harakiri"], _source.LookedUp);
        Assert.Equal(14537, (await _repository.GetRankingAsync())!.Entries[0].Film.TmdbId);
    }

    [Fact]
    public async Task RefreshIfStaleAsync_TmdbWithoutTheFilm_IsRetriedLater()
    {
        ListingOf("harakiri");
        _source.Movies["harakiri"] = 14537;
        _tmdb
            .Setup(t => t.GetDetailsAsync(14537, MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((TmdbMovieDetails?)null);

        var outcome = await Build().RefreshIfStaleAsync(filmBudget: 10);

        Assert.Equal(LetterboxdTopRefreshOutcome.Pending, outcome);
        Assert.Equal(0, _repository.FilmWrites);
    }

    private sealed class FakeTopSource : ILetterboxdTopSource
    {
        public LetterboxdTopListing? Listing { get; set; }

        public Dictionary<string, int> Movies { get; } = new(StringComparer.Ordinal);

        public HashSet<string> NotMovies { get; } = new(StringComparer.Ordinal) { "a-mini-series" };

        public List<string> LookedUp { get; } = [];

        public int ListingReads { get; private set; }

        public Task<LetterboxdTopListing?> ReadListingAsync(CancellationToken ct = default)
        {
            ListingReads++;
            return Task.FromResult(Listing);
        }

        public Task<LetterboxdFilmLookup> FindFilmAsync(string slug, CancellationToken ct = default)
        {
            lock (LookedUp)
                LookedUp.Add(slug);
            if (Movies.TryGetValue(slug, out var id))
                return Task.FromResult(LetterboxdFilmLookup.Movie(id));
            return Task.FromResult(NotMovies.Contains(slug) ? LetterboxdFilmLookup.NotAMovie : LetterboxdFilmLookup.Unavailable);
        }
    }

    private sealed class PassThroughPosters : IPosterImageStore
    {
        public string? ToPublicPosterPath(string? posterUrl) => posterUrl;

        public Task<PosterImageBlob?> GetOrFetchAsync(string normalizedTmdbHttpsUrl, CancellationToken ct = default) =>
            Task.FromResult<PosterImageBlob?>(null);

        public Task<PosterImageBlob?> GetByKeyAsync(string posterKey, CancellationToken ct = default) =>
            Task.FromResult<PosterImageBlob?>(null);

        public Task<string?> FindSourceUrlAsync(string posterKey, CancellationToken ct = default) =>
            Task.FromResult<string?>(null);
    }
}
