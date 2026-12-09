using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Shared;

public sealed class AgeLimitedTitlesTests
{
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();

    private TmdbAgeLimitedTitles Sut() =>
        new(_tmdb.Object, Options.Create(new MoviePickerOptions { TmdbApiKey = "key" }));

    private static Event Night(int? maxAgeRating) => new()
    {
        Id = "evt1",
        Title = "Soirée",
        Slug = "soiree",
        Config = new EventConfig { MaxAgeRating = maxAgeRating }
    };

    private static Movie MovieOf(string id, int tmdbId, bool excluded = false) => new()
    {
        Id = id,
        EventId = "evt1",
        TmdbId = tmdbId,
        Title = id,
        ExcludedFromWheel = excluded
    };

    private void GivenAgeRatings(params (int TmdbId, int? AgeRating)[] titles) =>
        _tmdb
            .Setup(t => t.GetEnrichmentsAsync(
                It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(),
                It.IsAny<string>(),
                It.IsAny<CatalogLanguage>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(titles.ToDictionary(
                title => (title.TmdbId, MovieMediaType.Movie),
                title => (TmdbMovieEnrichment?)new TmdbMovieEnrichment(null, [], null, null, AgeRating: title.AgeRating)));

    [Fact]
    public async Task AgeLimitedNight_PutsTheTitlesRatedAboveTheLimitOutOfTheDraw()
    {
        GivenAgeRatings((1, 16), (2, 12), (3, null), (4, 0));

        var movies = await Sut().LeaveOutOfTheDrawAsync(
            Night(12),
            [MovieOf("sixteen", 1), MovieOf("twelve", 2), MovieOf("unrated", 3), MovieOf("everyone", 4), MovieOf("unknown", 5)],
            CancellationToken.None);

        Assert.Equal(
            [("sixteen", true), ("twelve", false), ("unrated", false), ("everyone", false), ("unknown", false)],
            movies.Select(movie => (movie.Id, movie.ExcludedFromWheel)));
    }

    [Fact]
    public async Task AllAudiencesNight_KeepsOnlyTheTitlesForEveryone()
    {
        GivenAgeRatings((1, 10), (2, 0));

        var movies = await Sut().LeaveOutOfTheDrawAsync(Night(0), [MovieOf("ten", 1), MovieOf("everyone", 2)], CancellationToken.None);

        Assert.Equal([("ten", true), ("everyone", false)], movies.Select(movie => (movie.Id, movie.ExcludedFromWheel)));
    }

    [Fact]
    public async Task NightWithoutLimit_KeepsEveryTitleAsItIs_WithoutAskingTmdb()
    {
        var movies = await Sut().LeaveOutOfTheDrawAsync(Night(null), [MovieOf("adult", 1), MovieOf("excluded", 2, excluded: true)], CancellationToken.None);

        Assert.Equal([("adult", false), ("excluded", true)], movies.Select(movie => (movie.Id, movie.ExcludedFromWheel)));
        _tmdb.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task AgeLimitedNight_TellsWhetherOneTitleIsAboveTheLimit()
    {
        GivenAgeRatings((1, 18));

        Assert.True(await Sut().IsAboveTheLimitAsync(Night(16), MovieOf("adult", 1), CancellationToken.None));
        Assert.False(await Sut().IsAboveTheLimitAsync(Night(null), MovieOf("adult", 1), CancellationToken.None));
    }

    [Fact]
    public async Task TitleAlreadyLeftOutByHand_IsNotAboveTheLimit()
    {
        GivenAgeRatings((1, 0));

        Assert.False(await Sut().IsAboveTheLimitAsync(Night(10), MovieOf("excluded", 1, excluded: true), CancellationToken.None));
    }
}
