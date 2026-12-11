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
    private readonly LetterboxdTopRefreshGate _gate = new();
    private readonly MoviePickerOptions _options = new() { TmdbReadAccessToken = "token" };

    public LetterboxdTopRefresherTests()
    {
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, CatalogLanguage language, CancellationToken _) => Details(id, language));
    }

    private LetterboxdTopRefresher Build() =>
        new(_source, _repository, _tmdb.Object, new PassThroughPosters(), _quota, _gate, Options.Create(_options), _clock, NullLogger<LetterboxdTopRefresher>.Instance);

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
    public async Task RefreshAsync_EveryFilmFound_PublishesTheRankingWithBothLanguages()
    {
        ListingOf("harakiri", "come-and-see");
        _source.Movies["harakiri"] = 14537;
        _source.Movies["come-and-see"] = 25237;

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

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
    public async Task RefreshAsync_FilmThatIsNotAMovie_IsLeftOutButKeepsTheOthersInPlace()
    {
        ListingOf("harakiri", "a-mini-series", "come-and-see");
        _source.Movies["harakiri"] = 14537;
        _source.Movies["come-and-see"] = 25237;

        await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        var ranking = await _repository.GetRankingAsync();
        Assert.Equal([(1, "harakiri"), (3, "come-and-see")], ranking!.Entries.Select(e => (e.Rank, e.Slug)));
    }

    [Fact]
    public async Task RefreshAsync_VisitorBudgetSmallerThanTheNewFilms_KeepsWhatItFoundAndPublishesNothingYet()
    {
        var slugs = Enumerable.Range(1, LetterboxdTopRefresher.VisitorFilmBudget + 1).Select(n => $"film-{n}").ToArray();
        ListingOf(slugs);
        foreach (var (slug, index) in slugs.Select((slug, index) => (slug, index)))
            _source.Movies[slug] = 1000 + index;

        var first = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Visitor);

        Assert.Equal(LetterboxdTopRefreshOutcome.Pending, first);
        Assert.Null(await _repository.GetRankingAsync());
        Assert.Equal(LetterboxdTopRefresher.VisitorFilmBudget, _source.LookedUp.Count);

        _clock.Advance(TimeSpan.FromMinutes(11));
        var second = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Visitor);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, second);
        Assert.Equal(slugs.Length, _source.LookedUp.Distinct(StringComparer.Ordinal).Count());
        Assert.Equal(slugs.Length, (await _repository.GetRankingAsync())!.Entries.Count);
    }

    [Fact]
    public async Task RefreshAsync_LetterboxdUnreadable_KeepsTheLastRanking()
    {
        var kept = new LetterboxdTopRanking(ListUpdatedAt, Now.AddDays(-2), []);
        await _repository.SaveRankingAsync(kept);
        _source.Listing = null;

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Failed, outcome);
        Assert.Same(kept, await _repository.GetRankingAsync());
    }

    [Fact]
    public async Task RefreshAsync_FilmPageUnavailable_PublishesNothingAndRetriesItLater()
    {
        ListingOf("harakiri", "come-and-see");
        _source.Movies["harakiri"] = 14537;

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Pending, outcome);
        Assert.Null(await _repository.GetRankingAsync());
        Assert.Equal(1, _repository.FilmWrites);
    }

    [Theory]
    [InlineData(LetterboxdTopRefreshTrigger.Schedule, 19)]
    [InlineData(LetterboxdTopRefreshTrigger.Visitor, 47)]
    public async Task RefreshAsync_RankingRecentEnough_DoesNotReadLetterboxd(LetterboxdTopRefreshTrigger trigger, int hoursOld)
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddHours(-hoursOld), []));

        var outcome = await Build().RefreshAsync(trigger);

        Assert.Equal(LetterboxdTopRefreshOutcome.Fresh, outcome);
        Assert.Equal(0, _source.ListingReads);
        Assert.Empty(_quota.Calls);
    }

    [Theory]
    [InlineData(LetterboxdTopRefreshTrigger.Schedule, 20)]
    [InlineData(LetterboxdTopRefreshTrigger.Visitor, 48)]
    public async Task RefreshAsync_RankingOldEnough_ReadsLetterboxdAgain(LetterboxdTopRefreshTrigger trigger, int hoursOld)
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddHours(-hoursOld), []));

        await Build().RefreshAsync(trigger);

        Assert.Equal(1, _source.ListingReads);
    }

    [Fact]
    public async Task RefreshAsync_AttemptMadeByThisInstanceMinutesAgo_DoesNotReadLetterboxdEvenIfTheSharedCounterAllowsIt()
    {
        await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);
        _clock.Advance(TimeSpan.FromMinutes(5));

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Skipped, outcome);
        Assert.Equal(1, _source.ListingReads);
    }

    [Fact]
    public async Task RefreshAsync_TmdbUnreachable_KeepsTheFilmToRetryAndDoesNotThrow()
    {
        ListingOf("harakiri");
        _source.Movies["harakiri"] = 14537;
        _tmdb
            .Setup(t => t.GetDetailsAsync(14537, MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB answered 503"));

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Pending, outcome);
        Assert.Equal(0, _repository.FilmWrites);
    }

    [Fact]
    public async Task RefreshAsync_AnotherAttemptUnderWay_DoesNotReadLetterboxd()
    {
        _quota.Allows = false;

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Skipped, outcome);
        Assert.Equal(0, _source.ListingReads);
        var call = Assert.Single(_quota.Calls);
        Assert.Equal((1, TimeSpan.FromMinutes(10)), (call.Limit, call.Window));
    }

    [Fact]
    public async Task RefreshAsync_WithoutTmdb_DoesNotReadLetterboxd()
    {
        _options.TmdbReadAccessToken = null;

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Skipped, outcome);
        Assert.Equal(0, _source.ListingReads);
    }

    [Fact]
    public async Task RefreshAsync_KnownFilms_AreNotLookedUpAgain()
    {
        await _repository.SaveFilmAsync(new LetterboxdFilmRecord("harakiri", new LetterboxdTopFilm { TmdbId = 14537 }, Now.AddDays(-3)));
        ListingOf("harakiri", "ikiru");
        _source.Movies["ikiru"] = 3782;

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, outcome);
        Assert.Equal(["ikiru"], _source.LookedUp);
    }

    [Fact]
    public async Task RefreshAsync_FilmCheckedLongAgo_IsCheckedAgainButStaysPublishableIfThatFails()
    {
        var old = new LetterboxdFilmRecord("harakiri", new LetterboxdTopFilm { TmdbId = 14537 }, Now.AddDays(-31));
        await _repository.SaveFilmAsync(old);
        ListingOf("harakiri");

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, outcome);
        Assert.Equal(["harakiri"], _source.LookedUp);
        Assert.Equal(14537, (await _repository.GetRankingAsync())!.Entries[0].Film.TmdbId);
    }

    [Fact]
    public async Task RefreshAsync_TmdbWithoutTheFilm_LeavesItOutInsteadOfHoldingTheRankingBack()
    {
        ListingOf("harakiri", "come-and-see");
        _source.Movies["harakiri"] = 14537;
        _source.Movies["come-and-see"] = 25237;
        _tmdb
            .Setup(t => t.GetDetailsAsync(14537, MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((TmdbMovieDetails?)null);

        var outcome = await Build().RefreshAsync(LetterboxdTopRefreshTrigger.Schedule);

        Assert.Equal(LetterboxdTopRefreshOutcome.Published, outcome);
        Assert.Equal([(2, "come-and-see")], (await _repository.GetRankingAsync())!.Entries.Select(e => (e.Rank, e.Slug)));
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
