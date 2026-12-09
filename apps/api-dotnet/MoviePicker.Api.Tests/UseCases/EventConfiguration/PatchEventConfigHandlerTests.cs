using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.EventConfiguration;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.EventConfiguration;

public sealed class PatchEventConfigHandlerTests
{
    private readonly Mock<IEventRepository> _events;
    private readonly Mock<IParticipantRepository> _participants;
    private readonly Mock<IMovieRepository> _movies = new();
    private readonly Mock<ICurrentUserAccessor> _user;
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IPushSubscriptionRepository> _pushSubRepo = new();
    private readonly Mock<IPushNotificationSender> _pushSender = new();
    private readonly Mock<IUserNotificationRepository> _notifications = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly ImposedThemeResolver _imposedThemes;
    private readonly PatchEventConfigHandler _sut;

    public PatchEventConfigHandlerTests()
    {
        _events = new Mock<IEventRepository>();
        _participants = new Mock<IParticipantRepository>();
        _user = new Mock<ICurrentUserAccessor>();
        _user.Setup(u => u.GetUserId()).Returns("host");
        _imposedThemes = new ImposedThemeResolver(_tmdb.Object);
        _sut = new PatchEventConfigHandler(
            _events.Object,
            _participants.Object,
            _movies.Object,
            _user.Object,
            TestAudienceNotifier.Over(_participants.Object, _userRepo.Object, _pushSubRepo.Object, _pushSender.Object, _notifications.Object),
            new InMemoryFriendGroupRepository(),
            Mock.Of<IGroupNightAnnouncer>(),
            _unitOfWork,
            TimeProvider.System, _imposedThemes);
    }

    private static Event Evt() => new()
    {
        Id = "evt1",
        Title = "S",
        Date = TestDates.Upcoming,
        Time = "20:00",
        Slug = "s",
        CreatorUserId = "host",
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    [Fact]
    public async Task HandleAsync_NotHost_ThrowsForbidden()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _user.Setup(u => u.GetUserId()).Returns((string?)null);

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = "x" }));
    }

    [Fact]
    public async Task HandleAsync_WhenWinnerSet_ThrowsConflict()
    {
        var evt = Evt();
        evt = new Event
        {
            Id = evt.Id,
            Title = evt.Title,
            Date = evt.Date,
            Time = evt.Time,
            Slug = evt.Slug,
            CreatorUserId = evt.CreatorUserId,
            Winners = TestWinners.Won("m1"),
            CreatedAt = evt.CreatedAt,
            UpdatedAt = evt.UpdatedAt
        };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = "x" }));
    }

    [Fact]
    public async Task HandleAsync_Theme_Updates()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = "Polars" });

        Assert.Equal("Polars", res.Theme);
    }

    [Fact]
    public async Task HandleAsync_RichSharePreview_Updates()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { RichSharePreview = true });

        Assert.True(res.RichSharePreview);
    }

    [Fact]
    public async Task HandleAsync_MaxAgeRating_IsSetAndKeepsTheOtherRules()
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { AllowSeries = true, Theme = "Famille" } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxAgeRating = 12 });

        Assert.Equal(12, res.MaxAgeRating);
        Assert.True(res.HideAdultTitles);
        Assert.True(res.AllowSeries);
        Assert.Equal("Famille", res.Theme);
    }

    [Theory]
    [InlineData(18)]
    [InlineData(14)]
    [InlineData(-1)]
    public async Task HandleAsync_MaxAgeRating_OutsideTheOfferedLimits_IsRefused(int limit)
    {
        GivenAnOpenNight(Evt());

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { MaxAgeRating = limit }));

        Assert.Equal(ErrorCodes.MaxAgeRatingInvalid, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_ClearMaxAgeRating_LiftsTheLimit()
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { MaxAgeRating = 10 } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { ClearMaxAgeRating = true });

        Assert.Null(res.MaxAgeRating);
        Assert.False(res.HideAdultTitles);
    }

    [Fact]
    public async Task HandleAsync_OtherRule_KeepsTheAgeLimit()
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { MaxAgeRating = 10 } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = "Polars" });

        Assert.Equal(10, res.MaxAgeRating);
    }

    [Theory]
    [InlineData(null, true, 16)]
    [InlineData(10, true, 10)]
    [InlineData(10, false, null)]
    [InlineData(null, false, null)]
    public async Task HandleAsync_HideAdultTitlesFromAnOlderPage_MapsOnTheAgeLimit(int? current, bool hide, int? expected)
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { MaxAgeRating = current } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { HideAdultTitles = hide });

        Assert.Equal(expected, res.MaxAgeRating);
    }

    [Fact]
    public async Task HandleAsync_MaxAgeRating_IsLockedOnceAWinnerIsDrawn()
    {
        var evt = Evt() with { Winners = TestWinners.Won("m1") };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { MaxAgeRating = 12 }));

        Assert.Equal(ErrorCodes.EventConfigLockedWheel, ex.Reason);
    }

    private void GivenAnOpenNight(Event evt)
    {
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);
    }

    [Fact]
    public async Task HandleAsync_ImposedPerson_KeepsItsFilmographyOnTheNight()
    {
        GivenAnOpenNight(Evt());
        _tmdb.Setup(t => t.GetPersonCreditsAsync(11770, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbPersonCredits(
                new TmdbPerson(11770, "John Carpenter", null, true),
                [new TmdbSearchItem(1091, MovieMediaType.Movie, "The Thing", "1982", null)]));

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest
        {
            ImposedTheme = new ImposedThemeRequest { GenreIds = [27], PersonId = 11770 }
        });

        Assert.Equal("John Carpenter", res.ImposedTheme!.Person!.Name);
        Assert.True(res.ImposedTheme.Person.Directs);
        Assert.Equal([1091], res.ImposedTheme.Person.MovieIds);
        _events.Verify(r => r.UpdateAsync(
            It.Is<Event>(e => e.Config!.ImposedTheme!.Person!.Id == 11770),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_ImposedTheme_IsSetAndKeepsTheOtherRules()
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { MaxAgeRating = 16, Theme = "Horreur" } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest
        {
            ImposedTheme = new ImposedThemeRequest { GenreIds = [53, 27], YearFrom = 1980, YearTo = 1989 }
        });

        Assert.Equal([53, 27], res.ImposedTheme!.GenreIds);
        Assert.Equal(1980, res.ImposedTheme.YearFrom);
        Assert.Equal(1989, res.ImposedTheme.YearTo);
        Assert.Equal(16, res.MaxAgeRating);
        Assert.Equal("Horreur", res.Theme);
    }

    [Fact]
    public async Task HandleAsync_OtherRule_KeepsTheImposedTheme()
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { ImposedTheme = new ImposedTheme { GenreIds = [27] } } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { AllowSeries = true });

        Assert.Equal([27], res.ImposedTheme!.GenreIds);
    }

    [Fact]
    public async Task HandleAsync_EmptyImposedTheme_RemovesTheTheme()
    {
        GivenAnOpenNight(Evt() with { Config = new EventConfig { ImposedTheme = new ImposedTheme { GenreIds = [27] } } });

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { ImposedTheme = new ImposedThemeRequest() });

        Assert.Null(res.ImposedTheme);
        _events.Verify(r => r.UpdateAsync(It.Is<Event>(e => e.Config!.ImposedTheme == null), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_ImposedTheme_DropsRepeatedGenres()
    {
        GivenAnOpenNight(Evt());

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest
        {
            ImposedTheme = new ImposedThemeRequest { GenreIds = [27, 27, 53] }
        });

        Assert.Equal([27, 53], res.ImposedTheme!.GenreIds);
    }

    [Fact]
    public async Task HandleAsync_ImposedThemeWithNullGenres_ImposesOnlyThePeriod()
    {
        GivenAnOpenNight(Evt());

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest
        {
            ImposedTheme = new ImposedThemeRequest { GenreIds = null!, YearFrom = 1995 }
        });

        Assert.Empty(res.ImposedTheme!.GenreIds);
        Assert.Equal(1995, res.ImposedTheme.YearFrom);
    }

    public static TheoryData<int[], int?, int?> InvalidImposedThemes => new()
    {
        { [27, 53, 35, 18], null, null },
        { [10765], null, null },
        { [12345], null, null },
        { [], 1990, 1980 },
        { [], 1200, null },
        { [], null, 3000 }
    };

    [Theory]
    [MemberData(nameof(InvalidImposedThemes))]
    public async Task HandleAsync_InvalidImposedTheme_IsRefused(int[] genreIds, int? yearFrom, int? yearTo)
    {
        GivenAnOpenNight(Evt());
        var theme = new ImposedThemeRequest { GenreIds = genreIds, YearFrom = yearFrom, YearTo = yearTo };

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { ImposedTheme = theme }));

        Assert.Equal(ErrorCodes.ImposedThemeInvalid, ex.Reason);
        _events.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_ImposedTheme_IsLockedOnceAWinnerIsDrawn()
    {
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>()))
            .ReturnsAsync(Evt() with { Winners = TestWinners.Won("m1") });

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { ImposedTheme = new ImposedThemeRequest { GenreIds = [27] } }));

        Assert.Equal(ErrorCodes.EventConfigLockedWheel, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_AnonymousProposals_TurnsOn()
    {
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(Evt());
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { AnonymousProposals = true });

        Assert.True(res.AnonymousProposals);
        _events.Verify(r => r.UpdateAsync(
            It.Is<Event>(e => e.Config!.AnonymousProposals),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_LetterboxdRatings_TurnsOnAndKeepsTheOtherSettings()
    {
        var evt = Evt() with { Config = new EventConfig { AllowSeries = true, WinnerCount = 2 } };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { LetterboxdRatings = true });

        Assert.True(res.LetterboxdRatings);
        _events.Verify(r => r.UpdateAsync(
            It.Is<Event>(e => e.Config!.LetterboxdRatings && e.Config.AllowSeries && e.Config.WinnerCount == 2),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_OtherSetting_KeepsTheLetterboxdRatings()
    {
        var evt = Evt() with { Config = new EventConfig { LetterboxdRatings = true } };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { AllowSeries = true });

        Assert.True(res.LetterboxdRatings);
    }

    [Fact]
    public async Task HandleAsync_AnonymousProposals_CannotTurnOffOnceAMovieWasProposed()
    {
        var evt = Evt() with { Config = new EventConfig { AnonymousProposals = true } };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _movies.Setup(r => r.CountByEventIdAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(1);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { AnonymousProposals = false }));

        Assert.Equal(ErrorCodes.AnonymousProposalsLocked, ex.Reason);
        _events.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_AnonymousProposals_CannotTurnOnOnceAMovieWasProposed()
    {
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(Evt());
        _movies.Setup(r => r.CountByEventIdAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(1);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { AnonymousProposals = true }));

        Assert.Equal(ErrorCodes.AnonymousProposalsLocked, ex.Reason);
        _events.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_AnonymousProposals_CountsTheMoviesUnderTheEventLockBeforeTurningOff()
    {
        var evt = Evt() with { Config = new EventConfig { AnonymousProposals = true } };
        var locked = false;
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.LockForWriteAsync("evt1", It.IsAny<CancellationToken>()))
            .Callback(() => locked = true)
            .Returns(Task.CompletedTask);
        _movies.Setup(r => r.CountByEventIdAsync("evt1", It.IsAny<CancellationToken>()))
            .Callback(() => Assert.True(locked && _unitOfWork.IsExecuting))
            .ReturnsAsync(0);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .Callback(() => Assert.True(_unitOfWork.IsExecuting))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { AnonymousProposals = false });

        Assert.False(res.AnonymousProposals);
        _movies.Verify(r => r.CountByEventIdAsync("evt1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_AnonymousNight_OtherChangesKeepItAnonymous()
    {
        var evt = Evt() with { Config = new EventConfig { AnonymousProposals = true } };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _movies.Setup(r => r.CountByEventIdAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(3);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = "Polars", AnonymousProposals = true });

        Assert.True(res.AnonymousProposals);
        Assert.Equal("Polars", res.Theme);
    }

    [Fact]
    public async Task HandleAsync_CoHost_ChangesTheRules()
    {
        var evt = Evt() with { CreatorUserId = "creator", CoHostUserIds = ["co-host"] };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _user.Setup(u => u.GetUserId()).Returns("co-host");
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxVotesPerParticipant = 2 });

        Assert.Equal(2, res.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxVotes_ValidValue_Updates()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxVotesPerParticipant = 3 });

        Assert.Equal(3, res.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxVotes_Zero_ClearsLimit()
    {
        var evt = Evt() with { Config = new EventConfig { MaxVotesPerParticipant = 3 } };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxVotesPerParticipant = 0 });

        Assert.Null(res.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxVotes_Omitted_KeepsCurrent()
    {
        var evt = Evt() with { Config = new EventConfig { MaxVotesPerParticipant = 3 } };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = "Polars" });

        Assert.Equal(3, res.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxVotes_Negative_ThrowsBadRequest()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { MaxVotesPerParticipant = -1 }));
        _events.Verify(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_MaxVotes_HasNoUpperBound()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxVotesPerParticipant = 500 });

        Assert.Equal(500, res.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxParticipants_ValidValue_Updates()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participants.Setup(p => p.CountByEventIdAsync(evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(3);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxParticipants = 8 });

        Assert.Equal(8, res.MaxParticipants);
    }

    [Fact]
    public async Task HandleAsync_MaxParticipants_Zero_ClearsCap()
    {
        var evt = Evt() with
        {
            Config = new EventConfig { MaxParticipants = 4 }
        };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxParticipants = 0 });

        Assert.Null(res.MaxParticipants);
    }

    [Fact]
    public async Task HandleAsync_MaxParticipants_OutOfRange_ThrowsBadRequest()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { MaxParticipants = 501 }));
    }

    [Fact]
    public async Task HandleAsync_MaxParticipants_BelowCurrentCount_ThrowsConflict()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participants.Setup(p => p.CountByEventIdAsync(evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(7);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { MaxParticipants = 5 }));
        Assert.Equal(ErrorCodes.ParticipantLimitBelowCurrent, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_MaxParticipants_CountsAndSavesUnderTheEventLock()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        var steps = new List<string>();
        _events.Setup(r => r.LockForWriteAsync(evt.Id, It.IsAny<CancellationToken>()))
            .Callback(() => steps.Add(_unitOfWork.IsExecuting ? "lock" : "lock-outside"))
            .Returns(Task.CompletedTask);
        _participants.Setup(p => p.CountByEventIdAsync(evt.Id, It.IsAny<CancellationToken>()))
            .Callback(() => steps.Add(_unitOfWork.IsExecuting ? "count" : "count-outside"))
            .ReturnsAsync(4);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .Callback(() => steps.Add(_unitOfWork.IsExecuting ? "save" : "save-outside"))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        await _sut.HandleAsync("s", new PatchEventConfigRequest { MaxParticipants = 5 });

        Assert.Equal(["lock", "count", "save"], steps);
    }

    [Fact]
    public async Task HandleAsync_Title_Valid_Updates()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        await _sut.HandleAsync("s", new PatchEventConfigRequest { Title = "Nouvelle soirée" });

        _events.Verify(r => r.UpdateAsync(
            It.Is<Event>(e => e.Title == "Nouvelle soirée"),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_Title_Trimmed()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);

        await _sut.HandleAsync("s", new PatchEventConfigRequest { Title = "  Soirée  " });

        _events.Verify(r => r.UpdateAsync(
            It.Is<Event>(e => e.Title == "Soirée"),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_Title_Empty_ThrowsBadRequest()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { Title = "   " }));
    }

    [Fact]
    public async Task HandleAsync_Theme_TooLong_ThrowsBadRequest()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = new string('a', EventConfig.ThemeMaxLength + 1) }));

        Assert.Equal(ErrorCodes.EventThemeTooLong, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_Theme_AtTheLimitOnceTrimmed_Updates()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _events.Setup(r => r.UpdateAsync(It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((Event e, CancellationToken _) => e);
        var theme = new string('a', EventConfig.ThemeMaxLength);

        var res = await _sut.HandleAsync("s", new PatchEventConfigRequest { Theme = $"  {theme}  " });

        Assert.Equal(theme, res.Theme);
    }

    [Fact]
    public async Task HandleAsync_Title_TooLong_ThrowsBadRequest()
    {
        var evt = Evt();
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { Title = new string('a', 201) }));
    }

    [Fact]
    public async Task HandleAsync_Title_WhenFinished_ThrowsConflict()
    {
        var evt = Evt() with { ClosedAt = DateTimeOffset.UtcNow.AddDays(-1) };
        _events.Setup(r => r.GetBySlugAsync("s", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            _sut.HandleAsync("s", new PatchEventConfigRequest { Title = "Nouveau nom" }));
        Assert.Equal(ErrorCodes.EventTitleLockedFinished, ex.Reason);
    }
}
