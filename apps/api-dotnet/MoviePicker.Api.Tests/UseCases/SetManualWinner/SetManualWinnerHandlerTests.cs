using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.SetManualWinner;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.SetManualWinner;

public sealed class SetManualWinnerHandlerTests
{
    private readonly Mock<IEventRepository> _eventRepo = new();
    private readonly Mock<IMovieRepository> _movieRepo = new();
    private readonly Mock<ICurrentUserAccessor> _currentUserAccessor = new();
    private readonly Mock<IPosterImageStore> _posterStore = new();
    private readonly Mock<IWinnerAnnouncer> _winnerAnnouncer = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly Mock<IWinnerRuntimes> _runtimes = new();
    private readonly Mock<IAgeLimitedTitles> _ageLimitedTitles = new();
    private readonly SetManualWinnerHandler _sut;

    private const string HostUserId = "host-user";

    private static Event ActiveEvent(string creatorUserId = HostUserId) => new()
    {
        Id = "evt1",
        Title = "Soirée",
        Date = TestDates.Upcoming,
        Time = "20:00",
        Slug = "soiree",
        CreatorUserId = creatorUserId,
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    private static Movie MovieOf(string id, string eventId, string title = "Choisi") => new()
    {
        Id = id,
        EventId = eventId,
        ParticipantId = "p1",
        TmdbId = 1,
        Title = title,
        Year = "2020",
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    private static SetManualWinnerRequest Request(string movieId) => new() { MovieId = movieId };

    public SetManualWinnerHandlerTests()
    {
        _currentUserAccessor.Setup(c => c.GetUserId()).Returns(HostUserId);
        _posterStore.Setup(s => s.ToPublicPosterPath(It.IsAny<string?>())).Returns((string? u) => u);
        _eventRepo.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);
        _sut = new SetManualWinnerHandler(
            _eventRepo.Object,
            _movieRepo.Object,
            _currentUserAccessor.Object,
            _posterStore.Object,
            _winnerAnnouncer.Object,
            _runtimes.Object,
            _ageLimitedTitles.Object,
            _unitOfWork,
            NullLogger<SetManualWinnerHandler>.Instance,
            TimeProvider.System);
    }

    [Fact]
    public async Task HandleAsync_EventNotFound_ThrowsNotFoundException()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("bad", It.IsAny<CancellationToken>())).ReturnsAsync((Event?)null);

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync("bad", Request("mov1")));
    }

    [Fact]
    public async Task HandleAsync_NotHost_ThrowsForbiddenException()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(ActiveEvent("real"));

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => _sut.HandleAsync("evt1", Request("mov1")));
        Assert.Equal(ErrorCodes.HostOnly, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_EventFinished_ThrowsConflictException()
    {
        var evt = ActiveEvent() with { ClosedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync("evt1", Request("mov1")));
        Assert.Equal(ErrorCodes.EventFinished, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_UnknownMovie_ThrowsNotFoundException()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(ActiveEvent());
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync((Movie?)null);

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync("evt1", Request("mov1")));
        _eventRepo.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_MovieFromAnotherEvent_ThrowsNotFoundException()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(ActiveEvent());
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync(MovieOf("mov1", "otherEvent"));

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync("evt1", Request("mov1")));
        _eventRepo.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TitleAboveTheAgeLimit_IsRefusedAsTheWinner()
    {
        var night = ActiveEvent() with { Config = new EventConfig { MaxAgeRating = 10 } };
        var adult = MovieOf("mov1", "evt1");
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(night);
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync(adult);
        _ageLimitedTitles.Setup(h => h.IsAboveTheLimitAsync(night, adult, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync("evt1", Request("mov1")));

        Assert.Equal(ErrorCodes.AboveAgeLimit, ex.Reason);
        Assert.Equal(10, ex.Parameters!["age"]);
        _eventRepo.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TitleOutsideTheImposedTheme_IsRefusedAsTheWinner()
    {
        var night = ActiveEvent() with
        {
            Config = new EventConfig { ImposedTheme = new ImposedTheme { GenreIds = [27] } }
        };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(night);
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(MovieOf("mov1", "evt1") with { GenreIds = [35] });

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync("evt1", Request("mov1")));

        Assert.Equal(ErrorCodes.OffTheme, ex.Reason);
        _eventRepo.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_MovieExcludedFromWheel_ThrowsConflictException()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(ActiveEvent());
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(MovieOf("mov1", "evt1") with { ExcludedFromWheel = true });

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync("evt1", Request("mov1")));
        Assert.Equal(ErrorCodes.MovieExcludedFromWheel, ex.Reason);
        _eventRepo.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_Success_StoresManualWinnerAndAnnounces()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(ActiveEvent());
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync(MovieOf("mov1", "evt1"));
        Event? captured = null;
        _eventRepo.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .Callback<Event, CancellationToken>((e, _) => captured = e)
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var result = await _sut.HandleAsync("evt1", Request("mov1"));

        Assert.Equal("mov1", result.Winner.Id);
        Assert.NotNull(captured);
        var winner = Assert.Single(captured.Winners);
        Assert.Equal("mov1", winner.MovieId);
        Assert.Equal(WinnerPickMethod.Manual, winner.Method);
        _winnerAnnouncer.Verify(
            a => a.QueueAsync(It.IsAny<Event>(), "Choisi", WinnerPickMethod.Manual, It.IsAny<string?>(), It.IsAny<CancellationToken>()),
            Times.Once);
        Assert.Equal(1, _unitOfWork.Executions);
        _winnerAnnouncer.Verify(a => a.SendAsync(It.IsAny<IEnumerable<QueuedNotification?>>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_Success_KeepsTheRuntimeOfThePickedFilmSoTheNightEndsWithIt()
    {
        var chosen = MovieOf("mov1", "evt1", "Interstellar");
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(ActiveEvent());
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync(chosen);
        _runtimes.Setup(r => r.LookUpAsync(chosen, It.IsAny<CancellationToken>())).ReturnsAsync(169);

        await _sut.HandleAsync("evt1", Request("mov1"));

        _eventRepo.Verify(
            r => r.UpdateAsync(It.Is<Event>(e => e.Winners.Single().RuntimeMinutes == 169), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_AnonymousNight_DoesNotRevealWhoProposedTheWinner()
    {
        var night = ActiveEvent() with
        {
            Config = new EventConfig { AnonymousProposals = true },
            CreatedAt = DateTimeOffset.UtcNow.AddDays(-3)
        };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(night);
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync(MovieOf("mov1", "evt1"));
        _eventRepo.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var result = await _sut.HandleAsync("evt1", Request("mov1"));

        Assert.Equal("mov1", result.Winner.Id);
        Assert.Equal(string.Empty, result.Winner.ParticipantId);
        Assert.Equal((night.CreatedAt, night.CreatedAt), (result.Winner.CreatedAt, result.Winner.UpdatedAt));
    }

    [Fact]
    public async Task HandleAsync_MovieAlreadyInThePalmares_Throws()
    {
        var evt = ActiveEvent() with
        {
            Config = new EventConfig { WinnerCount = 3 },
            Winners = TestWinners.Won("mov1")
        };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _movieRepo.Setup(r => r.GetByIdAsync("mov1", It.IsAny<CancellationToken>())).ReturnsAsync(MovieOf("mov1", "evt1"));

        await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync("evt1", Request("mov1")));
    }
}
