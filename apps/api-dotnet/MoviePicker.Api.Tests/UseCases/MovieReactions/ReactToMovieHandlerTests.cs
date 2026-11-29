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

public sealed class ReactToMovieHandlerTests
{
    private const string OwnerUserId = "user-owner";
    private const string ParticipantId = "p123456789012345678901234";

    private readonly Mock<IEventRepository> _eventRepo = new();
    private readonly Mock<IMovieRepository> _movieRepo = new();
    private readonly Mock<IParticipantRepository> _participantRepo = new();
    private readonly InMemoryMovieReactionRepository _reactions = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly ReactToMovieHandler _sut;

    public ReactToMovieHandlerTests()
    {
        _sut = new ReactToMovieHandler(
            _eventRepo.Object, _movieRepo.Object, _participantRepo.Object, _reactions, _unitOfWork, TimeProvider.System);
    }

    private static Movie MovieFor(Event evt) => new()
    {
        Id = "mov1",
        EventId = evt.Id,
        ParticipantId = "p0",
        TmdbId = 1,
        Title = "X",
        Year = "2020",
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    private static Participant ParticipantFor(Event evt, string? userId = OwnerUserId) => new()
    {
        Id = ParticipantId,
        EventId = evt.Id,
        Pseudo = "Alice",
        UserId = userId,
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    private static MovieReactionRequest Request(MovieReactionKind reaction) =>
        new() { ParticipantId = ParticipantId, Reaction = reaction };

    private Event GivenNight(Event? evt = null, string? participantUserId = OwnerUserId)
    {
        evt ??= new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Build();
        _eventRepo.Setup(r => r.GetBySlugAsync("soiree", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _movieRepo.Setup(r => r.GetByIdAndEventIdAsync("mov1", evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(MovieFor(evt));
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(ParticipantId, evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(ParticipantFor(evt, participantUserId));
        return evt;
    }

    private Task<IReadOnlyList<MovieReaction>> StoredAsync() =>
        _reactions.ListByEventAndMovieIdsAsync("evt1", ["mov1"]);

    [Fact]
    public async Task HandleAsync_StoresTheReactionOfTheCallersParticipation()
    {
        GivenNight();

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire));

        var stored = Assert.Single(await StoredAsync());
        Assert.Equal(("evt1", "mov1", ParticipantId, MovieReactionKind.Fire),
            (stored.EventId, stored.MovieId, stored.ParticipantId, stored.Reaction));
    }

    [Fact]
    public async Task HandleAsync_TwoDifferentReactions_AreBothKept()
    {
        GivenNight();

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire));
        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Scared));

        Assert.Equal(
            [MovieReactionKind.Fire, MovieReactionKind.Scared],
            (await StoredAsync()).Select(r => r.Reaction).Order());
    }

    [Fact]
    public async Task HandleAsync_SameReactionTwice_KeepsOne()
    {
        GivenNight();

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Love));
        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Love));

        Assert.Single(await StoredAsync());
    }

    [Fact]
    public async Task HandleAsync_AfterTheDraw_IsStillAllowed()
    {
        var drawn = new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Build() with
        {
            Winners = [new EventWinner { MovieId = "mov1", PickedAt = DateTimeOffset.UtcNow }]
        };
        GivenNight(drawn);

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Bored));

        Assert.Single(await StoredAsync());
    }

    [Fact]
    public async Task HandleAsync_FinishedNight_RefusesWithoutWriting()
    {
        GivenNight(new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Closed().Build());

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire)));

        Assert.Equal(ErrorCodes.EventFinished, ex.Reason);
        Assert.Empty(await StoredAsync());
    }

    [Fact]
    public async Task HandleAsync_SomeoneElsesParticipation_IsForbidden()
    {
        GivenNight(participantUserId: "someone-else");

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire)));

        Assert.Equal(ErrorCodes.ReactionOwnParticipationOnly, ex.Reason);
        Assert.Empty(await StoredAsync());
    }

    [Fact]
    public async Task HandleAsync_UnknownMovie_IsNotFound()
    {
        var evt = GivenNight();
        _movieRepo.Setup(r => r.GetByIdAndEventIdAsync("mov1", evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync((Movie?)null);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire)));

        Assert.Equal(ErrorCodes.MovieNotFound, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_LocksTheNightThenRereadsAndWritesInsideTheUnitOfWork()
    {
        var evt = GivenNight();
        var steps = new List<string>();
        void Step(string name)
        {
            if (_unitOfWork.IsExecuting)
                steps.Add(name);
        }
        _eventRepo.Setup(r => r.LockForWriteAsync(evt.Id, It.IsAny<CancellationToken>()))
            .Callback(() => Step("lock")).Returns(Task.CompletedTask);
        _movieRepo.Setup(r => r.GetByIdAndEventIdAsync("mov1", evt.Id, It.IsAny<CancellationToken>()))
            .Callback(() => Step("movie")).ReturnsAsync(MovieFor(evt));
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(ParticipantId, evt.Id, It.IsAny<CancellationToken>()))
            .Callback(() => Step("participant")).ReturnsAsync(ParticipantFor(evt));

        await _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire));

        Assert.Equal(["lock", "movie", "participant"], steps);
        Assert.Equal(1, _unitOfWork.Executions);
        Assert.Single(await StoredAsync());
    }

    [Fact]
    public async Task HandleAsync_MovieRemovedBeforeTheLock_RefusesWithoutWriting()
    {
        var evt = GivenNight();
        _movieRepo.SetupSequence(r => r.GetByIdAndEventIdAsync("mov1", evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(MovieFor(evt))
            .ReturnsAsync((Movie?)null);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            _sut.HandleAsync(OwnerUserId, "soiree", "mov1", Request(MovieReactionKind.Fire)));

        Assert.Equal(ErrorCodes.MovieNotFound, ex.Reason);
        Assert.Empty(await StoredAsync());
    }
}
