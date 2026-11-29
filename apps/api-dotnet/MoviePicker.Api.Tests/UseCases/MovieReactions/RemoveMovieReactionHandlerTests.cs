using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.MovieReactions;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.MovieReactions;

public sealed class RemoveMovieReactionHandlerTests
{
    private const string OwnerUserId = "user-owner";
    private const string ParticipantId = "p123456789012345678901234";

    private readonly Mock<IEventRepository> _eventRepo = new();
    private readonly Mock<IMovieRepository> _movieRepo = new();
    private readonly Mock<IParticipantRepository> _participantRepo = new();
    private readonly InMemoryMovieReactionRepository _reactions = new();
    private readonly RemoveMovieReactionHandler _sut;

    public RemoveMovieReactionHandlerTests()
    {
        _sut = new RemoveMovieReactionHandler(
            _eventRepo.Object, _movieRepo.Object, _participantRepo.Object, _reactions, TimeProvider.System);
    }

    private static MovieReactionRequest Request(MovieReactionKind reaction) =>
        new() { ParticipantId = ParticipantId, Reaction = reaction };

    private void GivenNight(Event evt, string? participantUserId = OwnerUserId)
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("soiree", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _movieRepo.Setup(r => r.GetByIdAndEventIdAsync("mov1", evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Movie { Id = "mov1", EventId = evt.Id, ParticipantId = "p0", TmdbId = 1, Title = "X" });
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(ParticipantId, evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Participant { Id = ParticipantId, EventId = evt.Id, Pseudo = "Alice", UserId = participantUserId });
    }

    private static Event OpenNight() => new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Build();

    private Task<MovieReaction> StoreAsync(MovieReactionKind reaction) =>
        _reactions.AddAsync(new MovieReaction { EventId = "evt1", MovieId = "mov1", ParticipantId = ParticipantId, Reaction = reaction });

    private async Task<IReadOnlyList<MovieReactionKind>> StoredAsync() =>
        (await _reactions.ListByEventAndMovieIdsAsync("evt1", ["mov1"])).Select(r => r.Reaction).ToList();

    [Fact]
    public async Task HandleAsync_RemovesOnlyThatReaction_AndSignalsTheChange()
    {
        GivenNight(OpenNight());
        await StoreAsync(MovieReactionKind.Fire);
        await StoreAsync(MovieReactionKind.Love);

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire));

        Assert.Equal([MovieReactionKind.Love], await StoredAsync());
        _eventRepo.Verify(r => r.MarkChangedAsync("evt1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_ReactionAlreadyGone_SucceedsWithoutSignalling()
    {
        GivenNight(OpenNight());

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire));

        _eventRepo.Verify(r => r.MarkChangedAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_FinishedNight_KeepsTheReaction()
    {
        GivenNight(new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Closed().Build());
        await StoreAsync(MovieReactionKind.Fire);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire)));

        Assert.Equal(ErrorCodes.EventFinished, ex.Reason);
        Assert.Equal([MovieReactionKind.Fire], await StoredAsync());
    }

    [Fact]
    public async Task HandleAsync_SomeoneElsesParticipation_IsForbidden()
    {
        GivenNight(OpenNight(), participantUserId: "someone-else");
        await StoreAsync(MovieReactionKind.Fire);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire)));

        Assert.Equal(ErrorCodes.ReactionOwnParticipationOnly, ex.Reason);
        Assert.Equal([MovieReactionKind.Fire], await StoredAsync());
    }
}
