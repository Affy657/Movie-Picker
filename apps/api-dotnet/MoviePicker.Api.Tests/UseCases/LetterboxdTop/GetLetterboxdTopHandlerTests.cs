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

public sealed class GetLetterboxdTopHandlerTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 11, 18, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset ListUpdatedAt = new(2026, 12, 7, 15, 44, 19, TimeSpan.Zero);

    private readonly InMemoryLetterboxdTopRepository _repository = new();
    private readonly Mock<ILetterboxdTopSource> _source = new();
    private readonly RecordingSharedQuota _quota = new();
    private readonly MovableClock _clock = new(Now);

    private GetLetterboxdTopHandler Build(TimeProvider? handlerClock = null)
    {
        var refresher = new LetterboxdTopRefresher(
            _source.Object,
            _repository,
            Mock.Of<ITmdbMovieSearch>(),
            Mock.Of<IPosterImageStore>(),
            _quota,
            new LetterboxdTopRefreshGate(),
            Options.Create(new MoviePickerOptions { TmdbReadAccessToken = "token" }),
            _clock,
            NullLogger<LetterboxdTopRefresher>.Instance);
        return new GetLetterboxdTopHandler(_repository, refresher, handlerClock ?? _clock);
    }

    private static LetterboxdTopEntry Entry(int rank, int tmdbId) => new(
        rank,
        $"film-{rank}",
        new LetterboxdTopFilm
        {
            TmdbId = tmdbId,
            Year = "1962",
            VoteAverage = 8.6,
            RuntimeMinutes = 133,
            GenreIds = [18],
            French = new LetterboxdTopTitle("Hara-kiri", "/posters/tmdb/fr.jpg"),
            English = new LetterboxdTopTitle("Harakiri", "/posters/tmdb/en.jpg")
        });

    [Theory]
    [InlineData(CatalogLanguage.French, "Hara-kiri", "/posters/tmdb/fr.jpg")]
    [InlineData(CatalogLanguage.English, "Harakiri", "/posters/tmdb/en.jpg")]
    public async Task HandleAsync_FreshRanking_GivesTheFilmsInRankOrderInTheReadersLanguage(
        CatalogLanguage language,
        string title,
        string poster)
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddHours(-2), [Entry(1, 14537), Entry(3, 25237)]));

        var response = await Build().HandleAsync(language);

        Assert.True(response.Ready);
        Assert.Equal(ListUpdatedAt, response.UpdatedAt);
        Assert.Equal(LetterboxdTopRanking.ListUrl, response.Url);
        Assert.Equal([(1, 14537), (3, 25237)], response.Items.Select(item => (item.Rank!.Value, item.Id)));
        var first = response.Items[0];
        Assert.Equal((title, poster, "1962", 133, 8.6), (first.Title, first.PosterPath, first.Year, first.RuntimeMinutes!.Value, first.VoteAverage!.Value));
        Assert.Equal(MovieMediaType.Movie, first.MediaType);
        Assert.Equal([18], first.GenreIds);
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_NoRankingYet_IsNotReadyAndTriesToBuildIt()
    {
        var response = await Build().HandleAsync(CatalogLanguage.French);

        Assert.False(response.Ready);
        Assert.Empty(response.Items);
        Assert.Null(response.UpdatedAt);
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_RankingLeftBehindByTheSchedule_StillServesItWhileLetterboxdIsUnreadable()
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddDays(-3), [Entry(1, 14537)]));

        var response = await Build().HandleAsync(CatalogLanguage.French);

        Assert.True(response.Ready);
        Assert.Single(response.Items);
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_RankingADayOld_IsServedWithoutReadingLetterboxdBecauseTheScheduleRefreshesIt()
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddHours(-30), [Entry(1, 14537)]));

        var response = await Build().HandleAsync(CatalogLanguage.French);

        Assert.Single(response.Items);
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_LetterboxdTooSlow_ServesWhatIsStoredOnceTheTimeLimitIsReached()
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddDays(-3), [Entry(1, 14537)]));
        _source
            .Setup(s => s.ReadListingAsync(It.IsAny<CancellationToken>()))
            .Returns(async (CancellationToken token) =>
            {
                await Task.Delay(Timeout.Infinite, token);
                return null;
            });

        var response = await Build(new ExpiringAtOnce(Now)).HandleAsync(CatalogLanguage.French);

        Assert.Single(response.Items);
    }

    [Fact]
    public async Task HandleAsync_HeadOfTheRankingForTheHome_NeverWaitsOnLetterboxd()
    {
        var response = await Build().HandleAsync(CatalogLanguage.French, limit: 3);

        Assert.False(response.Ready);
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task RanksAsync_GivesEachFilmItsRankWithoutEverReadingLetterboxd()
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddDays(-3), [Entry(1, 14537), Entry(3, 25237)]));

        var response = await Build().RanksAsync();

        Assert.True(response.Ready);
        Assert.Equal([(14537, 1), (25237, 3)], response.Ranks.Select(rank => (rank.Id, rank.Rank)));
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task RanksAsync_NoRankingYet_IsNotReady()
    {
        var response = await Build().RanksAsync();

        Assert.False(response.Ready);
        Assert.Empty(response.Ranks);
        _source.Verify(s => s.ReadListingAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_WithALimit_GivesOnlyTheHeadOfTheRanking()
    {
        await _repository.SaveRankingAsync(new LetterboxdTopRanking(ListUpdatedAt, Now.AddHours(-2), [Entry(1, 14537), Entry(2, 25237), Entry(3, 346)]));

        var response = await Build().HandleAsync(CatalogLanguage.French, limit: 2);

        Assert.Equal([14537, 25237], response.Items.Select(item => item.Id));
    }

    private sealed class ExpiringAtOnce(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;

        public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period) =>
            base.CreateTimer(callback, state, dueTime == Timeout.InfiniteTimeSpan ? dueTime : TimeSpan.Zero, period);
    }
}
