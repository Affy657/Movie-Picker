using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.EventTemplates;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.EventTemplates;

internal sealed class FrozenClock : TimeProvider
{
    private readonly DateTimeOffset _now;

    public FrozenClock(DateTimeOffset now) => _now = now;

    public override DateTimeOffset GetUtcNow() => _now;
}

internal static class TemplateFixtures
{
    public static readonly DateTimeOffset Now = new(2026, 9, 10, 18, 0, 0, TimeSpan.Zero);

    public static EventTemplate Template(string id, string name, EventConfig? config = null) =>
        new()
        {
            Id = id,
            Name = name,
            Config = config ?? new EventConfig { WheelMode = WheelMode.WeightedByVotes },
            CreatedAt = Now.AddDays(-1)
        };

    public static User WithTemplates(params EventTemplate[] templates) =>
        new() { Id = "u1", EventTemplates = templates };

    public static SaveEventTemplateRequest Request(
        string? name = "Soirée horreur",
        string? theme = "🎃 Halloween",
        int? maxProposals = 3,
        int? maxParticipants = 8,
        WheelMode? wheelMode = WheelMode.WeightedByVotes,
        bool? allowSeries = false,
        bool? richSharePreview = true,
        int? winnerCount = null,
        int? maxVotes = 2) =>
        new()
        {
            Name = name,
            Theme = theme,
            MaxProposalsPerParticipant = maxProposals,
            MaxParticipants = maxParticipants,
            MaxVotesPerParticipant = maxVotes,
            WheelMode = wheelMode,
            AllowSeries = allowSeries,
            RichSharePreview = richSharePreview,
            WinnerCount = winnerCount
        };
}

public sealed class ListEventTemplatesHandlerTests
{
    private readonly Mock<IUserRepository> _users = new();
    private readonly ListEventTemplatesHandler _sut;

    public ListEventTemplatesHandlerTests()
    {
        _sut = new ListEventTemplatesHandler(_users.Object);
    }

    [Fact]
    public async Task HandleAsync_UserNotFound_Throws()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync("u1"));
    }

    [Fact]
    public async Task HandleAsync_NoTemplates_ReturnsEmptyList()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new User { Id = "u1" });

        var result = await _sut.HandleAsync("u1");

        Assert.Empty(result.Items);
    }

    [Fact]
    public async Task HandleAsync_KeepsStoredOrder()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(TemplateFixtures.WithTemplates(
                TemplateFixtures.Template("t1", "Soirée horreur"),
                TemplateFixtures.Template("t2", "Ciné du dimanche")));

        var result = await _sut.HandleAsync("u1");

        Assert.Equal(["Soirée horreur", "Ciné du dimanche"], result.Items.Select(i => i.Name));
    }

    [Fact]
    public async Task HandleAsync_ProjectsTheWholeConfig()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(TemplateFixtures.WithTemplates(
                TemplateFixtures.Template("t1", "Soirée horreur", new EventConfig
                {
                    Theme = "🎃 Halloween",
                    MaxProposalsPerParticipant = 3,
                    MaxParticipants = 8,
                    MaxVotesPerParticipant = 2,
                    WheelMode = WheelMode.StrictRandom,
                    AllowSeries = true,
                    AnonymousProposals = true,
                    LetterboxdRatings = true
                })));

        var listed = await _sut.HandleAsync("u1");
        var item = Assert.Single(listed.Items);
        Assert.True(item.AnonymousProposals);
        Assert.True(item.LetterboxdRatings);

        Assert.Equal("t1", item.Id);
        Assert.Equal("🎃 Halloween", item.Theme);
        Assert.Equal(3, item.MaxProposalsPerParticipant);
        Assert.Equal(8, item.MaxParticipants);
        Assert.Equal(2, item.MaxVotesPerParticipant);
        Assert.Equal(WheelMode.StrictRandom, item.WheelMode);
        Assert.True(item.AllowSeries);
    }
}

public sealed class CreateEventTemplateHandlerTests
{
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly CreateEventTemplateHandler _sut;
    private EventTemplate? _added;
    private DateTimeOffset? _addedAt;

    public CreateEventTemplateHandlerTests()
    {
        _users.Setup(u => u.AddEventTemplateAsync(
                It.IsAny<string>(), It.IsAny<EventTemplate>(), It.IsAny<int>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Callback((string _, EventTemplate t, int _, DateTimeOffset now, CancellationToken _) =>
            {
                _added = t;
                _addedAt = now;
            })
            .ReturnsAsync(true);
        _sut = new CreateEventTemplateHandler(_users.Object, new FrozenClock(TemplateFixtures.Now), new ImposedThemeResolver(_tmdb.Object));
    }

    private void HasUser(User user) =>
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(user);

    [Fact]
    public async Task HandleAsync_UserNotFound_Throws()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);

        await Assert.ThrowsAsync<NotFoundException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request()));
    }

    [Fact]
    public async Task HandleAsync_AppendsTheTemplateAtomicallyUnderTheCap()
    {
        HasUser(TemplateFixtures.WithTemplates(TemplateFixtures.Template("t1", "Ciné du dimanche")));

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request());

        Assert.NotNull(_added);
        Assert.Equal("Soirée horreur", _added!.Name);
        Assert.Equal(created.Id, _added.Id);
        Assert.False(string.IsNullOrEmpty(created.Id));
        Assert.Equal(TemplateFixtures.Now, _added.CreatedAt);
        _users.Verify(
            u => u.AddEventTemplateAsync("u1", It.IsAny<EventTemplate>(), EventTemplate.MaxPerUser, TemplateFixtures.Now, It.IsAny<CancellationToken>()),
            Times.Once);
        _users.Verify(u => u.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheAnonymousProposalsRule()
    {
        HasUser(new User { Id = "u1" });
        var request = TemplateFixtures.Request();

        await _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = request.Name,
            Theme = request.Theme,
            AnonymousProposals = true
        });

        Assert.True(_added!.Config.AnonymousProposals);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheLetterboxdRatingsChoice()
    {
        HasUser(new User { Id = "u1" });
        var request = TemplateFixtures.Request();

        await _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = request.Name,
            Theme = request.Theme,
            LetterboxdRatings = true
        });

        Assert.True(_added!.Config.LetterboxdRatings);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheAgeLimit()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = "Soirée en famille",
            MaxAgeRating = 10
        });

        Assert.Equal(10, _added!.Config.MaxAgeRating);
        Assert.Equal(10, created.MaxAgeRating);
        Assert.True(created.HideAdultTitles);
    }

    [Fact]
    public async Task HandleAsync_HideAdultTitlesFromAnOlderPage_SavesSixteenAsTheLimit()
    {
        HasUser(new User { Id = "u1" });

        await _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = "Soirée en famille",
            HideAdultTitles = true
        });

        Assert.Equal(16, _added!.Config.MaxAgeRating);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheImposedTheme()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = "Nuit de la trouille",
            ImposedTheme = new ImposedThemeRequest { GenreIds = [27, 53], YearFrom = 1980, YearTo = 1989 }
        });

        Assert.Equal([27, 53], _added!.Config.ImposedTheme!.GenreIds);
        Assert.Equal(1980, created.ImposedTheme!.YearFrom);
        Assert.Equal(1989, created.ImposedTheme.YearTo);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheImposedPersonWithItsFilmography()
    {
        HasUser(new User { Id = "u1" });
        _tmdb.Setup(t => t.GetPersonCreditsAsync(11770, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbPersonCredits(
                new TmdbPerson(11770, "John Carpenter", null, true),
                [new TmdbSearchItem(1091, MovieMediaType.Movie, "The Thing", "1982", null)]));

        var created = await _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = "Soirée Carpenter",
            ImposedTheme = new ImposedThemeRequest { PersonId = 11770 }
        });

        Assert.Equal([1091], _added!.Config.ImposedTheme!.Person!.MovieIds);
        Assert.Equal("John Carpenter", created.ImposedTheme!.Person!.Name);
    }

    [Fact]
    public async Task HandleAsync_InvalidImposedTheme_IsRefused()
    {
        HasUser(new User { Id = "u1" });

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _sut.HandleAsync("u1", new SaveEventTemplateRequest
        {
            Name = "Nuit de la trouille",
            ImposedTheme = new ImposedThemeRequest { GenreIds = [27, 53, 35, 18] }
        }));

        Assert.Equal(ErrorCodes.ImposedThemeInvalid, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_CapReached_Throws()
    {
        HasUser(new User { Id = "u1" });
        _users.Setup(u => u.AddEventTemplateAsync(
                It.IsAny<string>(), It.IsAny<EventTemplate>(), It.IsAny<int>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request()));

        Assert.Equal(ErrorCodes.EventTemplateLimitReached, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_TrimsNameAndTheme()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync(
            "u1",
            TemplateFixtures.Request(name: "  Soirée horreur  ", theme: "  🎃 Halloween  "));

        Assert.Equal("Soirée horreur", created.Name);
        Assert.Equal("🎃 Halloween", created.Theme);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task HandleAsync_BlankName_Throws(string? name)
    {
        HasUser(new User { Id = "u1" });

        await Assert.ThrowsAsync<BadRequestException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(name: name)));
    }

    [Fact]
    public async Task HandleAsync_NameTooLong_Throws()
    {
        HasUser(new User { Id = "u1" });

        await Assert.ThrowsAsync<BadRequestException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(name: new string('a', EventTemplate.MaxNameLength + 1))));
    }

    [Fact]
    public async Task HandleAsync_DuplicateNameIgnoringCase_Throws()
    {
        HasUser(TemplateFixtures.WithTemplates(TemplateFixtures.Template("t1", "Soirée horreur")));

        await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(name: "SOIRÉE HORREUR")));
    }

    [Fact]
    public async Task HandleAsync_BlankTheme_StoresNull()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request(theme: "   "));

        Assert.Null(created.Theme);
    }

    [Fact]
    public async Task HandleAsync_ZeroLimits_MeanNoLimit()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync(
            "u1",
            TemplateFixtures.Request(maxProposals: 0, maxParticipants: 0, maxVotes: 0));

        Assert.Null(created.MaxProposalsPerParticipant);
        Assert.Null(created.MaxParticipants);
        Assert.Null(created.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxVotes_IsStoredInTheTemplate()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request(maxVotes: 4));

        Assert.Equal(4, created.MaxVotesPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_MaxVotesNegative_Throws()
    {
        HasUser(new User { Id = "u1" });

        await Assert.ThrowsAsync<BadRequestException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(maxVotes: -1)));
    }

    [Fact]
    public async Task HandleAsync_KeepsTheWinnerCount()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request(winnerCount: 3));

        Assert.Equal(3, created.WinnerCount);
    }

    [Fact]
    public async Task HandleAsync_MissingWinnerCount_FallsBackToOne()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request());

        Assert.Equal(EventConfig.DefaultWinnerCount, created.WinnerCount);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(EventConfig.WinnerCountCap + 1)]
    public async Task HandleAsync_WinnerCountOutOfRange_Throws(int value)
    {
        HasUser(new User { Id = "u1" });

        await Assert.ThrowsAsync<BadRequestException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(winnerCount: value)));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(EventConfig.MaxProposalsPerParticipantCap + 1)]
    public async Task HandleAsync_MaxProposalsOutOfRange_Throws(int value)
    {
        HasUser(new User { Id = "u1" });

        await Assert.ThrowsAsync<BadRequestException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(maxProposals: value)));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(EventConfig.MaxParticipantsCap + 1)]
    public async Task HandleAsync_MaxParticipantsOutOfRange_Throws(int value)
    {
        HasUser(new User { Id = "u1" });

        await Assert.ThrowsAsync<BadRequestException>(
            () => _sut.HandleAsync("u1", TemplateFixtures.Request(maxParticipants: value)));
    }

    [Fact]
    public async Task HandleAsync_MissingWheelMode_FallsBackToWeighted()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request(wheelMode: null));

        Assert.Equal(WheelMode.WeightedByVotes, created.WheelMode);
    }


    [Fact]
    public async Task HandleAsync_KeepsRichSharePreviewDisabled()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request(richSharePreview: false));

        Assert.False(created.RichSharePreview);
    }

    [Fact]
    public async Task HandleAsync_MissingRichSharePreview_DefaultsToEnabled()
    {
        HasUser(new User { Id = "u1" });

        var created = await _sut.HandleAsync("u1", TemplateFixtures.Request(richSharePreview: null));

        Assert.True(created.RichSharePreview);
    }
    [Fact]
    public async Task HandleAsync_TouchesUpdatedAt()
    {
        HasUser(new User { Id = "u1", UpdatedAt = TemplateFixtures.Now.AddDays(-5) });

        await _sut.HandleAsync("u1", TemplateFixtures.Request());

        Assert.Equal(TemplateFixtures.Now, _addedAt);
    }
}

public sealed class UpdateEventTemplateHandlerTests
{
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly UpdateEventTemplateHandler _sut;
    private EventTemplate? _replaced;

    public UpdateEventTemplateHandlerTests()
    {
        _users.Setup(u => u.ReplaceEventTemplateAsync(
                It.IsAny<string>(), It.IsAny<EventTemplate>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Callback((string _, EventTemplate t, DateTimeOffset _, CancellationToken _) => _replaced = t)
            .ReturnsAsync(true);
        _sut = new UpdateEventTemplateHandler(_users.Object, new FrozenClock(TemplateFixtures.Now), new ImposedThemeResolver(_tmdb.Object));
    }

    private void HasUser(User user) =>
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(user);

    [Fact]
    public async Task HandleAsync_UserNotFound_Throws()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);

        await Assert.ThrowsAsync<NotFoundException>(
            () => _sut.HandleAsync("u1", "t1", TemplateFixtures.Request()));
    }

    [Fact]
    public async Task HandleAsync_UnknownTemplate_Throws()
    {
        HasUser(TemplateFixtures.WithTemplates(TemplateFixtures.Template("t1", "Soirée horreur")));

        await Assert.ThrowsAsync<NotFoundException>(
            () => _sut.HandleAsync("u1", "nope", TemplateFixtures.Request()));
    }

    [Fact]
    public async Task HandleAsync_KeepsIdAndCreationDate()
    {
        var original = TemplateFixtures.Template("t1", "Soirée horreur");
        HasUser(TemplateFixtures.WithTemplates(original));

        var updated = await _sut.HandleAsync("u1", "t1", TemplateFixtures.Request(name: "Soirée frissons"));

        Assert.Equal("t1", updated.Id);
        Assert.Equal("Soirée frissons", updated.Name);
        Assert.Equal("t1", _replaced!.Id);
        Assert.Equal(original.CreatedAt, _replaced.CreatedAt);
    }

    [Fact]
    public async Task HandleAsync_RequestWithoutTheRatingSource_KeepsTheStoredOne()
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée horreur", new EventConfig { LetterboxdRatings = true })));

        await _sut.HandleAsync("u1", "t1", TemplateFixtures.Request(name: "Soirée frissons"));

        Assert.True(_replaced!.Config.LetterboxdRatings);
    }

    [Fact]
    public async Task HandleAsync_ReplacesInPlaceThroughTheRepository()
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée horreur"),
            TemplateFixtures.Template("t2", "Ciné du dimanche")));

        await _sut.HandleAsync("u1", "t2", TemplateFixtures.Request(name: "Ciné du soir"));

        _users.Verify(
            u => u.ReplaceEventTemplateAsync(
                "u1",
                It.Is<EventTemplate>(t => t.Id == "t2" && t.Name == "Ciné du soir"),
                TemplateFixtures.Now,
                It.IsAny<CancellationToken>()),
            Times.Once);
        _users.Verify(u => u.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TemplateGoneMeanwhile_Throws()
    {
        HasUser(TemplateFixtures.WithTemplates(TemplateFixtures.Template("t1", "Soirée horreur")));
        _users.Setup(u => u.ReplaceEventTemplateAsync(
                It.IsAny<string>(), It.IsAny<EventTemplate>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        await Assert.ThrowsAsync<NotFoundException>(
            () => _sut.HandleAsync("u1", "t1", TemplateFixtures.Request()));
    }

    [Fact]
    public async Task HandleAsync_ReusingItsOwnName_IsAllowed()
    {
        HasUser(TemplateFixtures.WithTemplates(TemplateFixtures.Template("t1", "Soirée horreur")));

        var updated = await _sut.HandleAsync("u1", "t1", TemplateFixtures.Request(maxProposals: 5));

        Assert.Equal("Soirée horreur", updated.Name);
        Assert.Equal(5, updated.MaxProposalsPerParticipant);
    }

    [Fact]
    public async Task HandleAsync_TakingAnotherTemplateName_Throws()
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée horreur"),
            TemplateFixtures.Template("t2", "Ciné du dimanche")));

        await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync("u1", "t2", TemplateFixtures.Request(name: "soirée horreur")));
    }

    [Fact]
    public async Task HandleAsync_ReplacesTheWholeConfig()
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée horreur", new EventConfig
            {
                Theme = "🎃 Halloween",
                MaxProposalsPerParticipant = 3,
                AllowSeries = true
            })));

        var updated = await _sut.HandleAsync(
            "u1",
            "t1",
            TemplateFixtures.Request(theme: null, maxProposals: 5, allowSeries: false));

        Assert.Null(updated.Theme);
        Assert.Equal(5, updated.MaxProposalsPerParticipant);
        Assert.False(updated.AllowSeries);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(12)]
    public async Task HandleAsync_HideAdultTitlesFromAnOlderPage_KeepsTheStoredLimit(int storedLimit)
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée en famille", new EventConfig { MaxAgeRating = storedLimit })));

        var updated = await _sut.HandleAsync("u1", "t1", new SaveEventTemplateRequest
        {
            Name = "Dimanche en famille",
            HideAdultTitles = true
        });

        Assert.Equal(storedLimit, updated.MaxAgeRating);
    }

    [Fact]
    public async Task HandleAsync_WithoutALimit_ClearsTheStoredOne()
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée en famille", new EventConfig { MaxAgeRating = 12 })));

        var updated = await _sut.HandleAsync("u1", "t1", new SaveEventTemplateRequest { Name = "Soirée en famille" });

        Assert.Null(updated.MaxAgeRating);
    }

    [Fact]
    public async Task HandleAsync_ANewLimit_WinsOverTheStoredOne()
    {
        HasUser(TemplateFixtures.WithTemplates(
            TemplateFixtures.Template("t1", "Soirée en famille", new EventConfig { MaxAgeRating = 12 })));

        var updated = await _sut.HandleAsync("u1", "t1", new SaveEventTemplateRequest
        {
            Name = "Soirée en famille",
            MaxAgeRating = 10,
            HideAdultTitles = true
        });

        Assert.Equal(10, updated.MaxAgeRating);
    }
}

public sealed class DeleteEventTemplateHandlerTests
{
    private readonly Mock<IUserRepository> _users = new();
    private readonly DeleteEventTemplateHandler _sut;

    public DeleteEventTemplateHandlerTests()
    {
        _users.Setup(u => u.RemoveEventTemplateAsync(
                It.IsAny<string>(), It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _sut = new DeleteEventTemplateHandler(_users.Object, new FrozenClock(TemplateFixtures.Now));
    }

    [Fact]
    public async Task HandleAsync_UserNotFound_Throws()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync("u1", "t1"));
    }

    [Fact]
    public async Task HandleAsync_RemovesThatTemplateThroughTheRepository()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(TemplateFixtures.WithTemplates(
                TemplateFixtures.Template("t1", "Soirée horreur"),
                TemplateFixtures.Template("t2", "Ciné du dimanche")));

        await _sut.HandleAsync("u1", "t1");

        _users.Verify(
            u => u.RemoveEventTemplateAsync("u1", "t1", TemplateFixtures.Now, It.IsAny<CancellationToken>()),
            Times.Once);
        _users.Verify(u => u.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_UnknownTemplate_Throws()
    {
        _users.Setup(u => u.GetByIdAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(TemplateFixtures.WithTemplates(TemplateFixtures.Template("t1", "Soirée horreur")));
        _users.Setup(u => u.RemoveEventTemplateAsync(
                It.IsAny<string>(), It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync("u1", "t1"));
    }
}
