using Microsoft.Extensions.Caching.Memory;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdRatings;

public sealed class GetLetterboxdRatingHandlerTests
{
    private const int TmdbId = 27205;
    private const string InceptionUrl = "https://letterboxd.com/film/inception/";

    private readonly Mock<ILetterboxdRatingSource> _source = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly Mock<ISharedCache> _shared = new();
    private readonly MemoryCache _memory = new(new MemoryCacheOptions());

    public GetLetterboxdRatingHandlerTests() => TmdbAnswers(new TmdbMovieDetails(
        TmdbId, "Inception", null, null, null, [], null, [], [], "2010-07-15",
        Extras: new TmdbMovieDetailsExtras("Origen", null, [], null, null, null, null, null, [], [], [])));

    private void TmdbAnswers(TmdbMovieDetails? details) =>
        _tmdb.Setup(t => t.GetDetailsAsync(TmdbId, MovieMediaType.Movie, CatalogLanguage.English, It.IsAny<CancellationToken>()))
            .ReturnsAsync(details);

    private GetLetterboxdRatingHandler Build() =>
        new(_source.Object, _tmdb.Object, new SharedCacheReadThrough(_memory, _shared.Object, new SingleFlight()));

    private static readonly LetterboxdRatedFilm Inception = new(TmdbId, "Inception", "Origen", "2010");

    private void SourceAnswers(LetterboxdRatingLookup lookup) =>
        _source.Setup(s => s.FindAsync(Inception, It.IsAny<CancellationToken>())).ReturnsAsync(lookup);

    [Fact]
    public async Task HandleAsync_RatedFilm_GivesItsAverageCountAndPage()
    {
        SourceAnswers(LetterboxdRatingLookup.Found(new LetterboxdRating(4.24, 4_678_887, InceptionUrl)));

        var response = await Build().HandleAsync(TmdbId);

        Assert.NotNull(response.Rating);
        Assert.Equal(4.24, response.Rating.Average);
        Assert.Equal(4_678_887, response.Rating.Count);
        Assert.Equal(InceptionUrl, response.Rating.Url);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheAnswerForThreeDays()
    {
        SourceAnswers(LetterboxdRatingLookup.Found(new LetterboxdRating(4.24, 12, InceptionUrl)));

        await Build().HandleAsync(TmdbId);
        await Build().HandleAsync(TmdbId);

        _source.Verify(s => s.FindAsync(Inception, It.IsAny<CancellationToken>()), Times.Once);
        _shared.Verify(c => c.SetAsync(
            "letterboxd-rating-v1:27205",
            It.IsAny<LetterboxdRatingResponse>(),
            TimeSpan.FromDays(3),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_FilmWithoutRating_GivesNoRatingAndIsKeptToo()
    {
        SourceAnswers(LetterboxdRatingLookup.NotRated);

        var response = await Build().HandleAsync(TmdbId);

        Assert.Null(response.Rating);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<LetterboxdRatingResponse>(), TimeSpan.FromDays(3), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_SourceUnavailable_GivesNoRatingAndIsNotShared()
    {
        SourceAnswers(LetterboxdRatingLookup.Unavailable);

        var response = await Build().HandleAsync(TmdbId);

        Assert.Null(response.Rating);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<LetterboxdRatingResponse>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_FilmTmdbDoesNotGive_IsNotLookedUpNorShared()
    {
        TmdbAnswers(null);

        Assert.Null((await Build().HandleAsync(TmdbId)).Rating);
        AssertNothingLookedUpNorShared();
    }

    [Fact]
    public async Task HandleAsync_TmdbDown_IsNotLookedUpNorShared()
    {
        _tmdb.Setup(t => t.GetDetailsAsync(TmdbId, MovieMediaType.Movie, CatalogLanguage.English, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("down"));

        Assert.Null((await Build().HandleAsync(TmdbId)).Rating);
        AssertNothingLookedUpNorShared();
    }

    private void AssertNothingLookedUpNorShared()
    {
        _source.VerifyNoOtherCalls();
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<LetterboxdRatingResponse>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
