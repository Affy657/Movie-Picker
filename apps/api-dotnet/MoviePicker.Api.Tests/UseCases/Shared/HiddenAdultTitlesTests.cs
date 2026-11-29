using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.ContentWarnings;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Shared;

public sealed class HiddenAdultTitlesTests
{
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();

    private TmdbHiddenAdultTitles Sut() =>
        new(_tmdb.Object, Options.Create(new MoviePickerOptions { TmdbApiKey = "key" }));

    private static Event Night(bool hideAdultTitles) => new()
    {
        Id = "evt1",
        Title = "Soirée",
        Slug = "soiree",
        Config = new EventConfig { HideAdultTitles = hideAdultTitles }
    };

    private static Movie MovieOf(string id, int tmdbId, bool excluded = false) => new()
    {
        Id = id,
        EventId = "evt1",
        TmdbId = tmdbId,
        Title = id,
        ExcludedFromWheel = excluded
    };

    private void GivenWarnings(params (int TmdbId, ContentWarning[] Warnings)[] titles) =>
        _tmdb
            .Setup(t => t.GetEnrichmentsAsync(
                It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(),
                It.IsAny<string>(),
                It.IsAny<CatalogLanguage>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(titles.ToDictionary(
                title => (title.TmdbId, MovieMediaType.Movie),
                title => (TmdbMovieEnrichment?)new TmdbMovieEnrichment(null, [], null, null, ContentWarnings: title.Warnings)));

    [Fact]
    public async Task FamilyNight_PutsTheAdultTitlesOutOfTheDraw()
    {
        GivenWarnings((1, [ContentWarning.Adult]), (2, [ContentWarning.Violence]));

        var movies = await Sut().LeaveOutOfTheDrawAsync(Night(true), [MovieOf("adult", 1), MovieOf("violent", 2), MovieOf("unknown", 3)], CancellationToken.None);

        Assert.Equal(
            [("adult", true), ("violent", false), ("unknown", false)],
            movies.Select(movie => (movie.Id, movie.ExcludedFromWheel)));
    }

    [Fact]
    public async Task OrdinaryNight_KeepsEveryTitleAsItIs_WithoutAskingTmdb()
    {
        var movies = await Sut().LeaveOutOfTheDrawAsync(Night(false), [MovieOf("adult", 1), MovieOf("excluded", 2, excluded: true)], CancellationToken.None);

        Assert.Equal([("adult", false), ("excluded", true)], movies.Select(movie => (movie.Id, movie.ExcludedFromWheel)));
        _tmdb.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task FamilyNight_TellsWhetherOneTitleIsHidden()
    {
        GivenWarnings((1, [ContentWarning.Adult]));

        Assert.True(await Sut().IsHiddenAsync(Night(true), MovieOf("adult", 1), CancellationToken.None));
        Assert.False(await Sut().IsHiddenAsync(Night(false), MovieOf("adult", 1), CancellationToken.None));
    }
}
