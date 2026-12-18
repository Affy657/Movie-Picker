using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Watchers;

public sealed class GetNightWatchersHandlerTests
{
    private static readonly MovieListTitle InceptionTitle = new(WatchersWorld.Inception, MovieMediaType.Movie);
    private static readonly MovieListTitle MatrixTitle = new(WatchersWorld.Matrix, MovieMediaType.Movie);

    private readonly WatchersWorld _world = new();

    private GetNightWatchersHandler CreateSut() => new(_world.Events, _world.Participants, _world.Users, _world.TitleWatchers());

    [Fact]
    public async Task HandleAsync_NamesTheParticipantsWhoSawEachTitle_AtAPastNightOrElsewhere()
    {
        var lea = await _world.UserAsync("Lea");
        var tom = await _world.UserAsync("Tom");
        var ines = await _world.UserAsync("Ines");
        var tonight = await _world.NightAsync("2026-12-20");
        var leaHere = await _world.JoinAsync(tonight, "Léa", lea.Id);
        var tomHere = await _world.JoinAsync(tonight, "Tom", tom.Id);
        await _world.JoinAsync(tonight, "Inès", ines.Id);
        await _world.WatchedTogetherAsync("2026-09-01", [("Léa", lea.Id), ("Tom", tom.Id)]);
        await _world.WatchedElsewhereAsync(lea.Id, WatchersWorld.Matrix);
        await _world.WatchedElsewhereAsync(ines.Id, WatchersWorld.Matrix, MovieMediaType.Tv);

        var result = await CreateSut().HandleAsync(tonight.Slug, [InceptionTitle, MatrixTitle, new MovieListTitle(1, MovieMediaType.Movie)]);

        Assert.Equal(2, result.Titles.Count);
        var inception = result.Titles.Single(title => title.TmdbId == WatchersWorld.Inception);
        Assert.Equal(MovieMediaType.Movie, inception.MediaType);
        Assert.Equal(new[] { leaHere.Id, tomHere.Id }.Order(StringComparer.Ordinal), inception.ParticipantIds.Order(StringComparer.Ordinal));
        var matrix = result.Titles.Single(title => title.TmdbId == WatchersWorld.Matrix);
        Assert.Equal([leaHere.Id], matrix.ParticipantIds);
    }

    [Fact]
    public async Task HandleAsync_LeavesOutWhoKeepsTheirWatchedFilmsPrivate_AndGuestsWithoutAccount()
    {
        var hidden = await _world.UserAsync("Hidden", watchedPublic: false);
        var closed = await _world.UserAsync("Closed", profilePublic: false);
        var tonight = await _world.NightAsync("2026-12-20");
        await _world.JoinAsync(tonight, "Hidden", hidden.Id);
        await _world.JoinAsync(tonight, "Closed", closed.Id);
        await _world.JoinAsync(tonight, "Invité", null);
        await _world.WatchedElsewhereAsync(hidden.Id);
        await _world.WatchedElsewhereAsync(closed.Id);

        var result = await CreateSut().HandleAsync(tonight.Slug, [InceptionTitle]);

        Assert.Empty(result.Titles);
    }

    [Fact]
    public async Task HandleAsync_ANightThatHasNotHappenedYet_DoesNotCountAsSeen()
    {
        var lea = await _world.UserAsync("Lea");
        var tonight = await _world.NightAsync("2026-12-20");
        await _world.JoinAsync(tonight, "Léa", lea.Id);
        await _world.WatchedTogetherAsync("2026-12-24", [("Léa", lea.Id)]);

        var result = await CreateSut().HandleAsync(tonight.Slug, [InceptionTitle]);

        Assert.Empty(result.Titles);
    }

    [Fact]
    public async Task HandleAsync_NoTitleAsked_AnswersNothing()
    {
        var tonight = await _world.NightAsync("2026-12-20");

        var result = await CreateSut().HandleAsync(tonight.Slug, []);

        Assert.Empty(result.Titles);
    }

    [Fact]
    public async Task HandleAsync_UnknownNight_IsNotFound()
    {
        var ex = await Assert.ThrowsAsync<NotFoundException>(() => CreateSut().HandleAsync("nope", [InceptionTitle]));

        Assert.Equal(ErrorCodes.EventNotFound, ex.Reason);
    }
}
