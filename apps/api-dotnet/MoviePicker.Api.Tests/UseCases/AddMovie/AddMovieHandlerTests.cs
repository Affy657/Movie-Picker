using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.AddMovie;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.ContentWarnings;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.AddMovie;

public sealed class AddMovieHandlerTests
{
    private const string OwnerUserId = "user-owner";

    private readonly Mock<IEventRepository> _eventRepo;
    private readonly Mock<IMovieRepository> _movieRepo;
    private readonly Mock<IParticipantRepository> _participantRepo;
    private readonly Mock<IPosterImageStore> _posterStore;
    private readonly Mock<IUserRepository> _userRepo;
    private readonly Mock<IPushSubscriptionRepository> _pushSubRepo;
    private readonly Mock<IPushNotificationSender> _pushSender;
    private readonly Mock<ITmdbMovieSearch> _tmdb;
    private readonly Mock<IWatchedSeenMarks> _seenMarks = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly AddMovieHandler _sut;
    private static readonly string[] Genres = new[] { "Action" };
    private static readonly int[] GenreIds = new[] { 28, 878 };

    private static Event ActiveEvent(bool allowSeries = false) => new()
    {
        Id = "evt1",
        Title = "Soirée",
        Date = TestDates.Upcoming,
        Time = "20:00",
        Slug = "soiree",
        Config = new EventConfig { AllowSeries = allowSeries },
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    private static AddMovieRequest Request(
        string participantId = "p123456789012345678901234",
        MovieMediaType mediaType = MovieMediaType.Movie,
        IReadOnlyList<int>? genreIds = null,
        string year = "2010") => new()
        {
            TmdbId = 27205,
            MediaType = mediaType,
            Title = " Inception ",
            Year = year,
            PosterPath = "https://image.tmdb.org/t/p/w154/abc.jpg",
            GenreIds = genreIds,
            ParticipantId = participantId
        };

    private static readonly int[] SearchResultGenreIds = [878, 28];

    private static TmdbMovieDetails? KnownTitle(int tmdbId) => tmdbId switch
    {
        27205 => new TmdbMovieDetails(27205, "Inception", null, null, null, [], 148, [], [], "2010-07-16"),
        42 => new TmdbMovieDetails(42, "Breaking Bad", null, null, null, [], 47, [], [], "2008-01-20"),
        _ => null
    };

    private Participant ProposingParticipant(Event evt)
    {
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        return participant;
    }

    private Func<Movie?> CaptureInsertedMovie()
    {
        Movie? inserted = null;
        _movieRepo
            .Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback<Movie, CancellationToken>((m, _) => inserted = m)
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "mov1" });
        return () => inserted;
    }

    public AddMovieHandlerTests()
    {
        _eventRepo = new Mock<IEventRepository>();
        _movieRepo = new Mock<IMovieRepository>();
        _participantRepo = new Mock<IParticipantRepository>();
        _posterStore = new Mock<IPosterImageStore>();
        _userRepo = new Mock<IUserRepository>();
        _pushSubRepo = new Mock<IPushSubscriptionRepository>();
        _pushSender = new Mock<IPushNotificationSender>();
        _tmdb = new Mock<ITmdbMovieSearch>();
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((int id, MovieMediaType _, CatalogLanguage _, CancellationToken _) => KnownTitle(id));
        _posterStore.Setup(s => s.ToPublicPosterPath(It.IsAny<string?>())).Returns((string? u) => u);
        _participantRepo
            .Setup(r => r.ListByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _sut = new AddMovieHandler(
            _eventRepo.Object,
            _movieRepo.Object,
            _participantRepo.Object,
            _posterStore.Object,
            _userRepo.Object,
            TestAudienceNotifier.Over(_participantRepo.Object, _userRepo.Object, _pushSubRepo.Object, _pushSender.Object, Mock.Of<IUserNotificationRepository>()),
            _tmdb.Object,
            _seenMarks.Object,
            _unitOfWork,
            NullLogger<AddMovieHandler>.Instance,
            TimeProvider.System,
            Options.Create(new MoviePickerOptions()));
    }

    [Fact]
    public async Task HandleAsync_EventNotFound_ThrowsNotFoundException()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync("bad", It.IsAny<CancellationToken>())).ReturnsAsync((Event?)null);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync(OwnerUserId, "bad", Request()));
        Assert.Equal(ErrorCodes.EventNotFound, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_EventFinished_ThrowsConflictException()
    {
        var evt = new Event { Id = "evt1", Title = "Soirée", Date = "2000-01-01", Time = "20:00", Slug = "soiree", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request()));
        Assert.Equal(ErrorCodes.EventFinished, ex.Reason);
    }

    private static Event FamilyNight(int maxAgeRating = 12) => ActiveEvent(allowSeries: true) with
    {
        Config = new EventConfig { AllowSeries = true, MaxAgeRating = maxAgeRating }
    };

    private void GivenTmdbRates(MovieMediaType mediaType, int? ageRating, params ContentWarning[] warnings) =>
        _tmdb
            .Setup(t => t.GetDetailsAsync(27205, mediaType, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbMovieDetails(
                27205, "Inception", null, null, null, [], 148, [], [], "2010-07-16",
                Extras: new TmdbMovieDetailsExtras(null, null, [], null, null, null, null, null, [], [], [], warnings, ageRating)));

    [Theory]
    [InlineData(MovieMediaType.Movie)]
    [InlineData(MovieMediaType.Tv)]
    public async Task HandleAsync_TitleRatedAboveTheLimit_IsRefusedAndNotStored(MovieMediaType mediaType)
    {
        var participant = ProposingParticipant(FamilyNight());
        GivenTmdbRates(mediaType, 16, ContentWarning.Violence);

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id, mediaType)));

        Assert.Equal(ErrorCodes.AboveAgeLimit, ex.Reason);
        Assert.Equal(12, ex.Parameters!["age"]);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(12)]
    [InlineData(0)]
    public async Task HandleAsync_TitleRatedUpToTheLimitOrUnrated_IsAdded(int? ageRating)
    {
        var participant = ProposingParticipant(FamilyNight());
        var inserted = CaptureInsertedMovie();
        GivenTmdbRates(MovieMediaType.Movie, ageRating, ContentWarning.Violence, ContentWarning.Horror);

        await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted());
    }

    [Fact]
    public async Task HandleAsync_MarksTheProposalSeenForParticipantsWhoAlreadyWatchedIt()
    {
        var evt = ActiveEvent();
        var participant = ProposingParticipant(evt);
        CaptureInsertedMovie();

        await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        _seenMarks.Verify(
            s => s.MarkProposalAsync(
                It.Is<Event>(night => night.Id == evt.Id),
                It.Is<Movie>(movie => movie.Id == "mov1" && movie.TmdbId == 27205),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_TmdbDownInAFamilyNight_AddsTheTitleAsUnrated()
    {
        var participant = ProposingParticipant(FamilyNight());
        var inserted = CaptureInsertedMovie();
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB unavailable"));

        await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted());
    }

    [Fact]
    public async Task HandleAsync_AdultTitle_IsRefusedWhenTheHostLimitedTheAgeWhileItWasProposed()
    {
        var participant = ProposingParticipant(ActiveEvent());
        CaptureInsertedMovie();
        GivenTmdbRates(MovieMediaType.Movie, 18, ContentWarning.Adult);
        _eventRepo
            .SetupSequence(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(ActiveEvent())
            .ReturnsAsync(FamilyNight(16));

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));

        Assert.Equal(ErrorCodes.AboveAgeLimit, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    private static Event HorrorNightOfThe80s() => ActiveEvent() with
    {
        Config = new EventConfig { ImposedTheme = new ImposedTheme { GenreIds = [27, 53], YearFrom = 1980, YearTo = 1989 } }
    };

    private void GivenTmdbDescribes(int[] genreIds, string releaseDate) =>
        _tmdb
            .Setup(t => t.GetDetailsAsync(27205, MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbMovieDetails(27205, "The Thing", null, null, null, [], 109, [], genreIds, releaseDate));

    [Fact]
    public async Task HandleAsync_TitleOutsideTheImposedTheme_IsRefusedAndNotStored()
    {
        var participant = ProposingParticipant(HorrorNightOfThe80s());
        GivenTmdbDescribes([18, 80], "1972-03-14");

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));

        Assert.Equal(ErrorCodes.OffTheme, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TitleWithinTheImposedTheme_IsAdded()
    {
        var participant = ProposingParticipant(HorrorNightOfThe80s());
        var inserted = CaptureInsertedMovie();
        GivenTmdbDescribes([27, 878], "1982-06-25");

        await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted());
    }

    [Fact]
    public async Task HandleAsync_TmdbDownInAThemedNight_RefusesTheTitleEvenWhenTheBrowserSendsOnThemeFacts()
    {
        var participant = ProposingParticipant(HorrorNightOfThe80s());
        CaptureInsertedMovie();
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB unavailable"));

        var ex = await Assert.ThrowsAsync<ServiceUnavailableException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id, genreIds: [27], year: "1985")));

        Assert.Equal(ErrorCodes.ImposedThemeUnchecked, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TmdbDownWhileTheHostImposedATheme_RefusesTheTitle()
    {
        var participant = ProposingParticipant(ActiveEvent());
        CaptureInsertedMovie();
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB unavailable"));
        _eventRepo
            .SetupSequence(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(ActiveEvent())
            .ReturnsAsync(HorrorNightOfThe80s());

        var ex = await Assert.ThrowsAsync<ServiceUnavailableException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id, genreIds: [27], year: "1985")));

        Assert.Equal(ErrorCodes.ImposedThemeUnchecked, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TitleIsRefusedWhenTheHostImposedAThemeWhileItWasProposed()
    {
        var participant = ProposingParticipant(ActiveEvent());
        CaptureInsertedMovie();
        GivenTmdbDescribes([35], "2010-07-16");
        _eventRepo
            .SetupSequence(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(ActiveEvent())
            .ReturnsAsync(HorrorNightOfThe80s());

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));

        Assert.Equal(ErrorCodes.OffTheme, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_AdultTitleInAnOrdinaryNight_IsAdded()
    {
        var participant = ProposingParticipant(ActiveEvent());
        var inserted = CaptureInsertedMovie();
        GivenTmdbRates(MovieMediaType.Movie, 18, ContentWarning.Adult);

        await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted());
    }

    [Fact]
    public async Task HandleAsync_TvSeriesNotAllowed_ThrowsConflictException()
    {
        var evt = ActiveEvent(allowSeries: false);
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => _sut.HandleAsync(OwnerUserId, "evt1", Request(mediaType: MovieMediaType.Tv)));
        Assert.Equal(ErrorCodes.TvShowsNotAllowed, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_ParticipantInvalid_ThrowsBadRequestException()
    {
        var evt = ActiveEvent();
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(It.IsAny<string>(), evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync((Participant?)null);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request()));
        Assert.Equal(ErrorCodes.InvalidParticipant, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_DuplicateTmdbId_ThrowsConflictException()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));
        Assert.Equal(ErrorCodes.MovieAlreadyProposed, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_SameTmdbIdDifferentMediaType_IsAllowed()
    {
        var evt = ActiveEvent(allowSeries: true);
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        var created = new Movie { Id = "mov1", EventId = evt.Id, ParticipantId = participant.Id, TmdbId = 42, MediaType = MovieMediaType.Tv, Title = "Breaking Bad", Year = "2008", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };

        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 42, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 42, MovieMediaType.Tv, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Breaking Bad", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>())).ReturnsAsync(created);

        var request = new AddMovieRequest
        {
            TmdbId = 42,
            MediaType = MovieMediaType.Tv,
            Title = "Breaking Bad",
            Year = "2008",
            PosterPath = null,
            ParticipantId = participant.Id
        };

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", request);
        Assert.Equal(MovieMediaType.Tv, result.MediaType);
    }

    [Fact]
    public async Task HandleAsync_PersistsTmdbGenreIds_OnAddedMovie()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        Movie? inserted = null;
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo
            .Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback<Movie, CancellationToken>((m, _) => inserted = m)
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "mov1" });
        _tmdb
            .Setup(t => t.GetDetailsAsync(27205, MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbMovieDetails(27205, "Inception", null, null, null, Array.Empty<string>(), 148, Genres, GenreIds, "2010-07-16"));

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted);
        Assert.Equal(GenreIds, inserted!.GenreIds);
        Assert.Equal(GenreIds, result.GenreIds);
    }

    [Fact]
    public async Task HandleAsync_TitleYearAndPosterComeFromTmdb_NotFromTheBrowser()
    {
        var participant = ProposingParticipant(ActiveEvent());
        var inserted = CaptureInsertedMovie();
        _tmdb
            .Setup(t => t.GetDetailsAsync(27205, MovieMediaType.Movie, It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbMovieDetails(27205, "Inception", null, null, null, [], 148, [], GenreIds, "2010-07-16", PosterUrl: "https://image.tmdb.org/t/p/w500/real.jpg"));
        var forged = new AddMovieRequest
        {
            TmdbId = 27205,
            Title = "Votre compte est suspendu, écrivez-nous",
            Year = "1900",
            PosterPath = "https://image.tmdb.org/t/p/w154/forged.jpg",
            ParticipantId = participant.Id
        };

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", forged);

        Assert.Equal(("Inception", "2010", "https://image.tmdb.org/t/p/w500/real.jpg"), (inserted()!.Title, inserted()!.Year, inserted()!.PosterPath));
        Assert.Equal("Inception", result.Title);
        _movieRepo.Verify(r => r.ExistsByEventAndTitleCaseInsensitiveAsync("evt1", "Inception", "2010", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_OpenNight_StoresTheMovieUnderAnOrdinaryIdAndShowsItsTime()
    {
        var evt = ActiveEvent();
        var participant = ProposingParticipant(evt);
        var inserted = CaptureInsertedMovie();

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.Equal(inserted()!.CreatedAt, result.CreatedAt);
        _movieRepo.Verify(r => r.InsertWithUntimedIdAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_AnonymousNight_StoresTheMovieUnderAnUntimedIdAndDatesItFromTheNight()
    {
        var evt = ActiveEvent() with
        {
            Config = new EventConfig { AnonymousProposals = true },
            CreatedAt = DateTimeOffset.UtcNow.AddDays(-2)
        };
        var participant = ProposingParticipant(evt);
        Movie? inserted = null;
        _movieRepo
            .Setup(r => r.InsertWithUntimedIdAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback<Movie, CancellationToken>((m, _) => inserted = m)
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "a1b2c3d4e5f6a1b2c3d4e5f6" });

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted);
        Assert.Equal("a1b2c3d4e5f6a1b2c3d4e5f6", result.Id);
        Assert.Equal(evt.CreatedAt, result.CreatedAt);
        Assert.Equal(evt.CreatedAt, result.UpdatedAt);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_IdUnknownToTmdb_IsRefused()
    {
        var participant = ProposingParticipant(ActiveEvent());
        var request = new AddMovieRequest { TmdbId = 999_999_999, Title = "Titre inventé", Year = "2024", ParticipantId = participant.Id };

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => _sut.HandleAsync(OwnerUserId, "evt1", request));

        Assert.Equal(ErrorCodes.MovieNotFound, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TmdbUnavailable_KeepsTheBrowserTitleWithoutDirectionalControls()
    {
        var participant = ProposingParticipant(ActiveEvent());
        var inserted = CaptureInsertedMovie();
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB unavailable"));
        var request = new AddMovieRequest { TmdbId = 27205, Title = " \u202EInception ", Year = "2010", ParticipantId = participant.Id };

        await _sut.HandleAsync(OwnerUserId, "evt1", request);

        Assert.Equal(("Inception", "2010"), (inserted()!.Title, inserted()!.Year));
    }

    [Theory]
    [InlineData(" 2010 ", "2010")]
    [InlineData("   ", "")]
    [InlineData("", "")]
    public async Task HandleAsync_TmdbUnavailable_StoresTheBrowserYearTrimmed(string requestedYear, string storedYear)
    {
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB unavailable"));
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        Movie? inserted = null;
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo
            .Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback<Movie, CancellationToken>((m, _) => inserted = m)
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "mov1" });

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id, year: requestedYear));

        Assert.Equal(storedYear, inserted!.Year);
        Assert.Equal(storedYear, result.Year);
    }

    [Fact]
    public async Task HandleAsync_TmdbFails_AddsMovieWithoutGenres()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        Movie? inserted = null;
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo
            .Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback<Movie, CancellationToken>((m, _) => inserted = m)
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "mov1" });
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("TMDB indisponible"));

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.NotNull(inserted);
        Assert.Empty(inserted!.GenreIds);
        Assert.Equal("mov1", result.Id);
    }

    [Fact]
    public async Task HandleAsync_TmdbFails_KeepsTheGenresOfTheSearchResult()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        Movie? inserted = null;
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo
            .Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback<Movie, CancellationToken>((m, _) => inserted = m)
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "mov1" });
        _tmdb
            .Setup(t => t.GetDetailsAsync(It.IsAny<int>(), It.IsAny<MovieMediaType>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("TMDB unavailable"));

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id, genreIds: SearchResultGenreIds));

        Assert.Equal(SearchResultGenreIds, inserted!.GenreIds);
        Assert.Equal(SearchResultGenreIds, result.GenreIds);
    }

    [Fact]
    public async Task HandleAsync_SameTmdbIdSameMediaType_StillRejected()
    {
        var evt = ActiveEvent(allowSeries: true);
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 42, MovieMediaType.Tv, It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var request = new AddMovieRequest
        {
            TmdbId = 42,
            MediaType = MovieMediaType.Tv,
            Title = "Breaking Bad",
            Year = "2008",
            ParticipantId = participant.Id
        };

        await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync(OwnerUserId, "evt1", request));
    }

    [Fact]
    public async Task HandleAsync_DuplicateTitle_ThrowsConflictException()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));
        Assert.Equal(ErrorCodes.MovieTitleAlreadyProposed, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_InvalidPosterPath_ThrowsBadRequestException()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        var req = new AddMovieRequest { TmdbId = 27205, Title = "Inception", Year = "2010", PosterPath = "not-a-valid-absolute-uri", ParticipantId = participant.Id };

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _sut.HandleAsync(OwnerUserId, "evt1", req));
        Assert.Equal(ErrorCodes.InvalidPosterPath, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_PosterFromForeignHost_ThrowsBadRequestException()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        var req = new AddMovieRequest { TmdbId = 27205, Title = "Inception", Year = "2010", PosterPath = "https://tracker.example/pixel.png", ParticipantId = participant.Id };

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _sut.HandleAsync(OwnerUserId, "evt1", req));
        Assert.Equal(ErrorCodes.InvalidPosterPath, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_WithProposalLimit_LocksTheEventThenCountsAndInsertsInsideTheUnitOfWork()
    {
        var evt = ActiveEvent() with { Config = new EventConfig { MaxProposalsPerParticipant = 3 } };
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        var steps = new List<string>();
        _eventRepo.Setup(r => r.LockForWriteAsync(evt.Id, It.IsAny<CancellationToken>()))
            .Callback(() => steps.Add(_unitOfWork.IsExecuting ? "lock" : "lock-outside")).Returns(Task.CompletedTask);
        _movieRepo.Setup(r => r.CountByEventAndParticipantAsync(evt.Id, participant.Id, It.IsAny<CancellationToken>()))
            .Callback(() => steps.Add(_unitOfWork.IsExecuting ? "count" : "count-outside")).ReturnsAsync(1);
        _movieRepo.Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()))
            .Callback(() => steps.Add(_unitOfWork.IsExecuting ? "insert" : "insert-outside"))
            .ReturnsAsync((Movie m, CancellationToken _) => m with { Id = "mov1" });
        var req = new AddMovieRequest { TmdbId = 27205, Title = "Inception", Year = "2010", PosterPath = null, ParticipantId = participant.Id };

        await _sut.HandleAsync(OwnerUserId, "evt1", req);

        Assert.Equal(["lock", "count", "insert"], steps);
        Assert.Equal(1, _unitOfWork.Executions);
    }

    [Fact]
    public async Task HandleAsync_ParticipantRemovedWhileTheFilmWasOnItsWay_RefusesTheFilm()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.SetupSequence(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>()))
            .ReturnsAsync(participant)
            .ReturnsAsync((Participant?)null);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));

        Assert.Equal(ErrorCodes.InvalidParticipant, ex.Reason);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_NightAlreadyHoldsTheMostFilmsItCanList_RefusesTheFilm()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.CountByEventIdAsync(evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(EventConfig.MaxMoviesPerEventCap);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));

        Assert.Equal(ErrorCodes.EventMovieLimitReached, ex.Reason);
        Assert.Equal(EventConfig.MaxMoviesPerEventCap, ex.Parameters!["max"]);
        _movieRepo.Verify(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_MaxProposalsPerParticipant_RejectsWhenAtLimit()
    {
        var evt = new Event
        {
            Id = "evt1",
            Title = "Soirée",
            Date = TestDates.Upcoming,
            Time = "20:00",
            Slug = "soiree",
            Config = new EventConfig { MaxProposalsPerParticipant = 1 },
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.CountByEventAndParticipantAsync(evt.Id, participant.Id, It.IsAny<CancellationToken>())).ReturnsAsync(1);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id)));
        Assert.Equal(ErrorCodes.ProposalLimitReached, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_Success_ReturnsMovieWithScoreZero()
    {
        var evt = ActiveEvent();
        var participant = new Participant { Id = "p123456789012345678901234", EventId = evt.Id, Pseudo = "Alice", UserId = OwnerUserId, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        var createdMovie = new Movie { Id = "mov1", EventId = evt.Id, ParticipantId = participant.Id, TmdbId = 27205, Title = "Inception", Year = "2010", PosterPath = "https://image.tmdb.org/t/p/w154/abc.jpg", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow };
        _eventRepo.Setup(r => r.GetBySlugAsync("evt1", It.IsAny<CancellationToken>())).ReturnsAsync(evt);
        _participantRepo.Setup(r => r.FindByIdAndEventIdAsync(participant.Id, evt.Id, It.IsAny<CancellationToken>())).ReturnsAsync(participant);
        _movieRepo.Setup(r => r.ExistsByEventAndTmdbIdAsync(evt.Id, 27205, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.ExistsByEventAndTitleCaseInsensitiveAsync(evt.Id, "Inception", It.IsAny<string?>(), It.IsAny<CancellationToken>())).ReturnsAsync(false);
        _movieRepo.Setup(r => r.InsertAsync(It.IsAny<Movie>(), It.IsAny<CancellationToken>())).ReturnsAsync(createdMovie);

        var result = await _sut.HandleAsync(OwnerUserId, "evt1", Request(participant.Id));

        Assert.Equal("mov1", result.Id);
        Assert.Equal("Inception", result.Title);
        Assert.Equal(27205, result.TmdbId);
        Assert.Equal(participant.Pseudo, result.ProposerPseudo);
        Assert.Equal(0, result.Score);
        Assert.Equal(0, result.Up);
        Assert.Equal(0, result.Down);
        Assert.Empty(result.SeenByPseudos);
        Assert.Empty(result.VotersUpPseudos);
        _eventRepo.Verify(r => r.LockForWriteAsync(evt.Id, It.IsAny<CancellationToken>()), Times.Once);
    }
}
