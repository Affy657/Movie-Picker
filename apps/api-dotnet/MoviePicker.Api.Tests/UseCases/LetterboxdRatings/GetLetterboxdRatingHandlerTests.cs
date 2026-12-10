using Microsoft.Extensions.Caching.Memory;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdRatings;

public sealed class GetLetterboxdRatingHandlerTests
{
    private const int TmdbId = 27205;
    private const string InceptionUrl = "https://letterboxd.com/film/inception/";

    private readonly Mock<ILetterboxdRatingSource> _source = new();
    private readonly Mock<ISharedCache> _shared = new();
    private readonly MemoryCache _memory = new(new MemoryCacheOptions());

    private GetLetterboxdRatingHandler Build() =>
        new(_source.Object, new SharedCacheReadThrough(_memory, _shared.Object, new SingleFlight()));

    private void SourceAnswers(LetterboxdRatingLookup lookup) =>
        _source.Setup(s => s.FindAsync(TmdbId, It.IsAny<CancellationToken>())).ReturnsAsync(lookup);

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

        _source.Verify(s => s.FindAsync(TmdbId, It.IsAny<CancellationToken>()), Times.Once);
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
}
