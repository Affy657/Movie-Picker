using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using ModelContextProtocol;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.AddMovie;
using MoviePicker.Api.Application.UseCases.AnnounceWheelWinner;
using MoviePicker.Api.Application.UseCases.CreateEvent;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.GetMovieDetails;
using MoviePicker.Api.Application.UseCases.LaunchWheel;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.ListMovies;
using MoviePicker.Api.Application.UseCases.ListMyEvents;
using MoviePicker.Api.Application.UseCases.MovieRatings;
using MoviePicker.Api.Application.UseCases.SearchMovies;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Application.UseCases.VoteMovie;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Assistants.Mcp;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Assistants;

public sealed class AssistantMcpToolsTests
{
    private const string UserId = "user-1";
    private const string Slug = "soiree-du-vendredi";
    private const string MovieId = "movie-1";
    private const string ParticipantId = "64b7f0c2a1d3e4f5a6b7c8d9";
    private const string GroupId = "group-1";
    private const string WebBase = "https://web.example";
    private const string NightTitle = "Soirée du vendredi";

    private const string ApiBase = "https://api.example";

    private readonly Mock<ICurrentUserAccessor> currentUser = new();
    private readonly Mock<IUserRepository> users = new();
    private readonly Mock<IGetEventDetailHandler> nights = new();
    private readonly DefaultHttpContext http = new();

    public AssistantMcpToolsTests()
    {
        currentUser.Setup(accessor => accessor.GetUserId()).Returns(UserId);
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(Night(joined: true));
        SignInWith(AssistantScopes.Read, AssistantScopes.Write);
    }

    private AssistantToolContext Context() =>
        new(currentUser.Object, users.Object, Options.Create(new MoviePickerOptions { PublicWebBaseUrl = WebBase + "/", PublicApiBaseUrl = ApiBase }));

    private AssistantReadTools ReadTools() => new(Context());

    private AssistantActionTools ActionTools() => new(Context(), new HttpContextAccessor { HttpContext = http }, nights.Object);

    private void SignInWith(params string[] scopes)
    {
        var claims = new List<Claim> { new(ClaimTypes.NameIdentifier, UserId) };
        claims.AddRange(scopes.Select(scope => new Claim(AssistantBearerHandler.ScopeClaim, scope)));
        http.User = new ClaimsPrincipal(new ClaimsIdentity(claims, AssistantBearerHandler.SchemeName));
    }

    private static EventDetailResponse Night(bool joined) => new()
    {
        Slug = Slug,
        Title = NightTitle,
        Date = "2026-12-19",
        Time = "20:30",
        Lifecycle = "open",
        IsHost = true,
        Config = new EventConfigResponse { Theme = "Noël" },
        MyParticipant = joined ? new ParticipantResponse { Id = ParticipantId, Pseudo = "Adrien" } : null,
        Winners = [new EventWinnerResponse { MovieId = MovieId, PickMethod = "wheel" }],
        Participants = [new EventParticipantSummaryResponse { Id = ParticipantId, Pseudo = "Adrien" }]
    };

    private static MyEventSummaryDto Summary(string slug) => new()
    {
        Slug = slug,
        Title = NightTitle,
        Date = "2026-12-19",
        Time = "20:30",
        Lifecycle = "open",
        IsCreator = true,
        GroupName = "Les cinéphiles",
        ParticipantCount = 4,
        MovieCount = 6,
        WinnerMovies = [new MyEventWinnerMovieDto { Title = "Heat" }]
    };

    [Fact]
    public async Task ListMyNights_AsksForTheActiveNightsWithinTheCap_AndLinksEachNight()
    {
        var handler = new Mock<IListMyEventsHandler>();
        handler
            .Setup(h => h.HandleAsync(UserId, MyEventListScope.Active, 20, 0, "heat", false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MyEventsListResponse { Events = [Summary(Slug)], HasMore = true });

        var list = await ReadTools().ListMyNightsAsync(handler.Object, finished: false, search: "heat", limit: 99);

        Assert.True(list.HasMore);
        var night = Assert.Single(list.Nights);
        Assert.Equal(NightTitle, night.Title);
        Assert.True(night.IAmHost);
        Assert.Equal("Les cinéphiles", night.Group);
        Assert.Equal(["Heat"], night.Winners);
        Assert.StartsWith(WebBase + "/", night.Url);
        Assert.Contains(Slug, night.Url);
    }

    [Fact]
    public async Task ListMyNights_AsksForTheFinishedNights_AndAtLeastOne()
    {
        var handler = new Mock<IListMyEventsHandler>();
        handler
            .Setup(h => h.HandleAsync(UserId, MyEventListScope.Finished, 1, 0, null, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MyEventsListResponse());

        var list = await ReadTools().ListMyNightsAsync(handler.Object, finished: true, limit: 0);

        Assert.Empty(list.Nights);
        Assert.False(list.HasMore);
    }

    [Fact]
    public async Task ListMyNights_RefusesAnAnonymousCaller()
    {
        currentUser.Setup(accessor => accessor.GetUserId()).Returns((string?)null);

        await Assert.ThrowsAsync<McpException>(() => ReadTools().ListMyNightsAsync(Mock.Of<IListMyEventsHandler>()));
    }

    [Fact]
    public async Task GetNight_GivesEveryMovieWithTheWinnerAndTheUsersOwnVoteAndRating()
    {
        var movies = new Mock<IListMoviesForEventHandler>();
        movies
            .Setup(h => h.HandleAsync(Slug, AssistantToolContext.Language, ParticipantId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([
                new MovieWithScoreResponse
                {
                    Id = MovieId,
                    TmdbId = 949,
                    Title = "Heat",
                    Year = "1995",
                    ProposerPseudo = "Adrien",
                    PitchNote = "Un classique",
                    Score = 2,
                    Up = 3,
                    Down = 1,
                    MyVote = 1,
                    SeenByPseudos = ["Léa"],
                    Ratings = [new MovieRatingResponse { ParticipantId = "someone-else", Value = 4 }, new MovieRatingResponse { ParticipantId = ParticipantId, Value = 9 }]
                },
                new MovieWithScoreResponse { Id = "movie-2", TmdbId = 1399, MediaType = MovieMediaType.Tv, Title = "Game of Thrones" }
            ]);

        var night = await ReadTools().GetNightAsync(nights.Object, movies.Object, Mock.Of<IGetLetterboxdRatingHandler>(), Slug);

        Assert.True(night.IJoined);
        Assert.True(night.IAmHost);
        Assert.Equal("Noël", night.Theme);
        Assert.Equal(["Adrien"], night.Participants);
        Assert.Equal(2, night.Movies.Count);
        var heat = night.Movies[0];
        Assert.True(heat.Winner);
        Assert.Equal("movie", heat.MediaType);
        Assert.Equal(9, heat.MyRatingOutOf10);
        Assert.Equal(1, heat.MyVote);
        Assert.Equal(["Léa"], heat.SeenBy);
        var series = night.Movies[1];
        Assert.False(series.Winner);
        Assert.Equal("tv", series.MediaType);
        Assert.Null(series.MyRatingOutOf10);
        Assert.Equal("draw", heat.WonBy);
        Assert.Null(series.WonBy);
        Assert.Equal(2, night.DrawPool);
        Assert.Null(night.Group);
    }

    [Theory]
    [InlineData("wheel", "draw")]
    [InlineData("manual", "host")]
    public async Task GetNight_SaysWhetherTheWinnerWasDrawnOrChosenByTheHost(string pickMethod, string wonBy)
    {
        var night = Night(joined: true);
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(new EventDetailResponse
        {
            Slug = night.Slug,
            Title = night.Title,
            Date = night.Date,
            Time = night.Time,
            Lifecycle = night.Lifecycle,
            Config = night.Config,
            MyParticipant = night.MyParticipant,
            Participants = night.Participants,
            Winners = [new EventWinnerResponse { MovieId = MovieId, PickMethod = pickMethod }]
        });
        var movies = MoviesOfTheNight(
            new MovieWithScoreResponse { Id = MovieId, Title = "Heat" },
            new MovieWithScoreResponse { Id = "movie-2", Title = "Ronin", ExcludedFromWheel = true });

        var card = await ReadTools().GetNightAsync(nights.Object, movies.Object, Mock.Of<IGetLetterboxdRatingHandler>(), Slug);

        Assert.Equal(wonBy, card.Movies[0].WonBy);
        Assert.Equal(1, card.DrawPool);
    }

    private static Mock<IListMoviesForEventHandler> MoviesOfTheNight(params MovieWithScoreResponse[] proposed)
    {
        var movies = new Mock<IListMoviesForEventHandler>();
        movies
            .Setup(h => h.HandleAsync(Slug, AssistantToolContext.Language, It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(proposed);
        return movies;
    }

    [Fact]
    public async Task GetNight_TurnsAnErrorOfTheAppIntoAToolError()
    {
        var missing = new Mock<IGetEventDetailHandler>();
        missing.Setup(h => h.HandleAsync(Slug, It.IsAny<CancellationToken>())).ThrowsAsync(Errors.EventNotFound());

        var error = await Assert.ThrowsAsync<McpException>(
            () => ReadTools().GetNightAsync(missing.Object, Mock.Of<IListMoviesForEventHandler>(), Mock.Of<IGetLetterboxdRatingHandler>(), Slug));

        Assert.IsType<MoviePickerException>(error.InnerException, exactMatch: false);
    }

    [Fact]
    public async Task ListMyGroups_GivesTheGroupsAndTheirNextNights()
    {
        var handler = new Mock<IListFriendGroupsHandler>();
        handler.Setup(h => h.HandleAsync(UserId, It.IsAny<CancellationToken>())).ReturnsAsync(new MyGroupsResponse
        {
            Groups = [new FriendGroupSummaryResponse { Id = GroupId, Name = "Les cinéphiles", Role = FriendGroupRole.Owner, MemberCount = 5 }],
            NextNights = [Summary(Slug)]
        });

        var groups = await ReadTools().ListMyGroupsAsync(handler.Object);

        var group = Assert.Single(groups.Groups);
        Assert.Equal(new GroupSummary(GroupId, "Les cinéphiles", nameof(FriendGroupRole.Owner), 5), group);
        Assert.Equal(Slug, Assert.Single(groups.NextNights).Slug);
    }

    [Fact]
    public async Task GetGroup_GivesMembersNightsAndTheSharedList()
    {
        var groups = new Mock<IGetFriendGroupHandler>();
        groups.Setup(h => h.HandleAsync(UserId, GroupId, It.IsAny<CancellationToken>())).ReturnsAsync(new FriendGroupDetailResponse
        {
            Id = GroupId,
            Name = "Les cinéphiles",
            Members = [new FriendGroupMemberResponse { DisplayName = "Léa" }],
            UpcomingNights = [Summary(Slug)],
            PastNights = Enumerable.Range(0, 25).Select(index => Summary($"past-{index}")).ToList()
        });
        var watchlists = new Mock<IGetGroupWatchlistHandler>();
        watchlists.Setup(h => h.HandleAsync(UserId, GroupId, It.IsAny<CancellationToken>())).ReturnsAsync(new FriendGroupWatchlistResponse
        {
            Items = [new MovieListItemResponse { TmdbId = 1399, MediaType = MovieMediaType.Tv, Title = "Game of Thrones", Year = "2011", VoteAverage = 8.4, RuntimeMinutes = 60 }]
        });

        var group = await ReadTools().GetGroupAsync(groups.Object, watchlists.Object, GroupId);

        Assert.Equal(["Léa"], group.Members);
        Assert.Single(group.UpcomingNights);
        Assert.Equal(20, group.PastNights.Count);
        Assert.Equal(new TitleItem(1399, "tv", "Game of Thrones", "2011", 8.4, 60), Assert.Single(group.ToWatch));
        Assert.Contains(GroupId, group.Url);
    }

    [Fact]
    public async Task GetMyWatchlist_ReadsTheListWithinTheCap()
    {
        var handler = new Mock<IGetWatchlistHandler>();
        handler.Setup(h => h.HandleAsync(UserId, false, 0, 50, It.IsAny<CancellationToken>())).ReturnsAsync(new WatchlistResponse
        {
            Items = [new WatchlistItemResponse { TmdbId = 949, Title = "Heat", Year = "1995" }],
            Total = 120
        });

        var list = await ReadTools().GetMyWatchlistAsync(handler.Object, limit: 500);

        Assert.Equal(120, list.Total);
        Assert.Equal("Heat", Assert.Single(list.Items).Title);
    }

    [Fact]
    public async Task SearchMovies_KeepsTheFirstTenResults()
    {
        var handler = new Mock<ISearchMoviesHandler>();
        handler
            .Setup(h => h.HandleAsync("star", null, AssistantToolContext.Language, null, true, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieSearchListResponse
            {
                Items = Enumerable.Range(1, 14).Select(id => new MovieSearchItemResponse { Id = id, Title = $"Star {id}" }).ToList()
            });

        var found = await ReadTools().SearchMoviesAsync(handler.Object, nights.Object, Mock.Of<IListMoviesForEventHandler>(), "star", includeSeries: true);

        Assert.Equal(10, found.Items.Count);
        Assert.Equal("Star 1", found.Items[0].Title);
        Assert.Null(found.ProposeIn);
    }

    [Fact]
    public async Task GetMovie_GivesTheStreamingServicesOnlyOnce_AndLinksTheMoviePage()
    {
        var handler = new Mock<IGetMovieDetailsHandler>();
        handler.Setup(h => h.HandleAsync(1399, MovieMediaType.Tv, AssistantToolContext.Language, It.IsAny<CancellationToken>())).ReturnsAsync(new MovieDetailsResponse
        {
            TmdbId = 1399,
            MediaType = MovieMediaType.Tv,
            Title = "Game of Thrones",
            Cast = ["A", "B", "C", "D", "E", "F", "G", "H"],
            Genres = ["Drame"],
            WatchProviders =
            [
                new WatchProviderOfferResponse { Name = "Max", Type = "flatrate" },
                new WatchProviderOfferResponse { Name = "Max", Type = "flatrate" },
                new WatchProviderOfferResponse { Name = "Apple TV", Type = "buy" }
            ]
        });

        var movie = await ReadTools().GetMovieAsync(handler.Object, 1399, "TV");

        Assert.Equal("tv", movie.MediaType);
        Assert.Equal(6, movie.Cast.Count);
        Assert.Equal(["Max"], movie.StreamingInFrance);
        Assert.Contains("1399", movie.Url);
    }

    [Fact]
    public async Task GetMovie_SaysWhenNoMovieHasTheId()
    {
        var error = await Assert.ThrowsAsync<McpException>(() => ReadTools().GetMovieAsync(Mock.Of<IGetMovieDetailsHandler>(), 1));

        Assert.Equal("No movie has this id.", error.Message);
    }

    [Fact]
    public async Task ProposeMovie_ProposesInTheUsersNameWithTheYearAndATrimmedPitch()
    {
        var movies = new Mock<IGetMovieDetailsHandler>();
        movies.Setup(h => h.HandleAsync(949, MovieMediaType.Movie, AssistantToolContext.Language, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieDetailsResponse { TmdbId = 949, Title = "Heat", ReleaseDate = "1995-12-15" });
        var handler = new Mock<IAddMovieHandler>();
        AddMovieRequest? sent = null;
        handler
            .Setup(h => h.HandleAsync(UserId, Slug, It.IsAny<AddMovieRequest>(), It.IsAny<CancellationToken>()))
            .Callback<string, string, AddMovieRequest, CancellationToken>((_, _, request, _) => sent = request)
            .ReturnsAsync(new MovieWithScoreResponse { Title = "Heat" });

        var done = await ActionTools().ProposeMovieAsync(movies.Object, handler.Object, Slug, 949, pitch: "  Pacino et De Niro  ");

        Assert.Equal("Heat is proposed.", done.Message);
        Assert.Contains(Slug, done.Url);
        Assert.NotNull(sent);
        Assert.Equal("1995", sent.Year);
        Assert.Equal("Pacino et De Niro", sent.PitchNote);
        Assert.Equal(ParticipantId, sent.ParticipantId);
    }

    [Fact]
    public async Task ProposeMovie_LeavesTheYearAndPitchEmptyWhenUnknown()
    {
        var movies = new Mock<IGetMovieDetailsHandler>();
        movies.Setup(h => h.HandleAsync(949, MovieMediaType.Movie, AssistantToolContext.Language, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieDetailsResponse { TmdbId = 949, Title = "Heat" });
        var handler = new Mock<IAddMovieHandler>();
        AddMovieRequest? sent = null;
        handler
            .Setup(h => h.HandleAsync(UserId, Slug, It.IsAny<AddMovieRequest>(), It.IsAny<CancellationToken>()))
            .Callback<string, string, AddMovieRequest, CancellationToken>((_, _, request, _) => sent = request)
            .ReturnsAsync(new MovieWithScoreResponse { Title = "Heat" });

        await ActionTools().ProposeMovieAsync(movies.Object, handler.Object, Slug, 949, pitch: "   ");

        Assert.NotNull(sent);
        Assert.Equal(string.Empty, sent.Year);
        Assert.Null(sent.PitchNote);
    }

    [Fact]
    public async Task ProposeMovie_RefusesATooLongPitch()
    {
        var movies = new Mock<IGetMovieDetailsHandler>();
        movies.Setup(h => h.HandleAsync(949, MovieMediaType.Movie, AssistantToolContext.Language, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieDetailsResponse { TmdbId = 949, Title = "Heat" });
        var handler = new Mock<IAddMovieHandler>();

        await Assert.ThrowsAsync<McpException>(
            () => ActionTools().ProposeMovieAsync(movies.Object, handler.Object, Slug, 949, pitch: new string('a', 141)));

        handler.Verify(h => h.HandleAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<AddMovieRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ProposeMovie_SaysWhenNoMovieHasTheId()
    {
        var error = await Assert.ThrowsAsync<McpException>(
            () => ActionTools().ProposeMovieAsync(Mock.Of<IGetMovieDetailsHandler>(), Mock.Of<IAddMovieHandler>(), Slug, 1));

        Assert.Equal("No movie has this id.", error.Message);
    }

    [Theory]
    [InlineData("up", 1, "Vote for recorded.")]
    [InlineData("DOWN", -1, "Vote against recorded.")]
    public async Task Vote_RecordsTheVoteInTheUsersName(string vote, int value, string message)
    {
        var handler = new Mock<IVoteMovieHandler>();

        var done = await ActionTools().VoteAsync(handler.Object, Slug, MovieId, vote);

        Assert.Equal(message, done.Message);
        handler.Verify(h => h.HandleAsync(
            UserId, Slug, MovieId,
            It.Is<VoteRequest>(request => request.ParticipantId == ParticipantId && request.Value == value),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task MarkSeen_MarksTheMovieInTheUsersName()
    {
        var handler = new Mock<IMarkAsSeenHandler>();

        var done = await ActionTools().MarkSeenAsync(handler.Object, Slug, MovieId);

        Assert.Equal("Marked as seen.", done.Message);
        handler.Verify(h => h.HandleAsync(
            UserId, Slug, MovieId,
            It.Is<MarkAsSeenRequest>(request => request.ParticipantId == ParticipantId),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Rate_RecordsHalfStarsOutOfTen()
    {
        var handler = new Mock<ISetMovieRatingHandler>();

        var done = await ActionTools().RateAsync(handler.Object, Slug, MovieId, 3.5);

        Assert.Equal("Rated 3.5 out of 5.", done.Message);
        handler.Verify(h => h.HandleAsync(
            UserId, Slug, MovieId,
            It.Is<SetMovieRatingRequest>(request => request.ParticipantId == ParticipantId && request.Value == 7),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task Rate_RefusesARatingOutOfRange(double stars)
    {
        var handler = new Mock<ISetMovieRatingHandler>();

        var error = await Assert.ThrowsAsync<McpException>(() => ActionTools().RateAsync(handler.Object, Slug, MovieId, stars));

        Assert.Equal("A rating goes from 0.5 to 5 stars.", error.Message);
        nights.Verify(h => h.HandleAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Actions_AreRefusedToAConnectionThatOnlyReads()
    {
        SignInWith(AssistantScopes.Read);
        var handler = new Mock<IVoteMovieHandler>();

        var error = await Assert.ThrowsAsync<McpException>(() => ActionTools().VoteAsync(handler.Object, Slug, MovieId));

        Assert.StartsWith("The user only allowed reading.", error.Message);
        handler.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Actions_AreRefusedToASessionCookieEvenWithAWriteClaim()
    {
        http.User = new ClaimsPrincipal(new ClaimsIdentity([new Claim(AssistantBearerHandler.ScopeClaim, AssistantScopes.Write)], "Cookies"));

        await Assert.ThrowsAsync<McpException>(() => ActionTools().MarkSeenAsync(Mock.Of<IMarkAsSeenHandler>(), Slug, MovieId));
    }

    [Fact]
    public async Task Actions_AskTheUserToJoinTheNightFirst()
    {
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(Night(joined: false));
        var handler = new Mock<IMarkAsSeenHandler>();

        var error = await Assert.ThrowsAsync<McpException>(() => ActionTools().MarkSeenAsync(handler.Object, Slug, MovieId));

        Assert.StartsWith("The user has not joined this movie night.", error.Message);
        handler.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CreateNight_CreatesItInTheUsersNameWithinTheGroup_AndShowsItsCardWithTheOtherMembers()
    {
        var creator = new Mock<ICreateEventHandler>();
        CreateEventRequest? sent = null;
        creator
            .Setup(h => h.HandleAsync(It.IsAny<CreateEventRequest>(), UserId, It.IsAny<CancellationToken>()))
            .Callback<CreateEventRequest, string?, CancellationToken>((request, _, _) => sent = request)
            .ReturnsAsync(new CreateEventResponse { Slug = Slug });
        var groups = new Mock<IGetFriendGroupHandler>();
        groups.Setup(h => h.HandleAsync(UserId, GroupId, It.IsAny<CancellationToken>())).ReturnsAsync(new FriendGroupDetailResponse
        {
            Id = GroupId,
            Name = "Ciné du jeudi",
            Members =
            [
                new FriendGroupMemberResponse { UserId = UserId, DisplayName = "Adrien" },
                new FriendGroupMemberResponse { UserId = "user-2", DisplayName = "Léa" },
                new FriendGroupMemberResponse { UserId = "user-3", DisplayName = "Tom" }
            ]
        });

        var card = await ActionTools().CreateNightAsync(
            creator.Object, groups.Object, MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(),
            "  Soirée du 26  ", " 2026-12-26 ", "21:00", $" {GroupId} ");

        Assert.NotNull(sent);
        Assert.Equal("Soirée du 26", sent.Title);
        Assert.Equal("2026-12-26", sent.Date);
        Assert.Equal("21:00", sent.Time);
        Assert.Equal(GroupId, sent.GroupId);
        Assert.Equal(Slug, card.Slug);
        Assert.NotNull(card.Group);
        Assert.Equal("Ciné du jeudi", card.Group.Name);
        Assert.Equal(["Léa", "Tom"], card.Group.Members);
        Assert.Contains(Slug, card.Url);
    }

    [Fact]
    public async Task CreateNight_WithoutAGroup_ShowsNoGroup()
    {
        var creator = new Mock<ICreateEventHandler>();
        creator
            .Setup(h => h.HandleAsync(It.Is<CreateEventRequest>(request => request.GroupId == null), UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new CreateEventResponse { Slug = Slug });
        var groups = new Mock<IGetFriendGroupHandler>();

        var card = await ActionTools().CreateNightAsync(
            creator.Object, groups.Object, MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(),
            "Soirée du 26", "2026-12-26", "21:00", "  ");

        Assert.Null(card.Group);
        groups.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CreateNight_InAGroupTheUserCannotRead_CreatesNothing()
    {
        var creator = new Mock<ICreateEventHandler>();
        var groups = new Mock<IGetFriendGroupHandler>();
        groups.Setup(h => h.HandleAsync(UserId, GroupId, It.IsAny<CancellationToken>())).ThrowsAsync(Errors.FriendGroupNotFound());

        await Assert.ThrowsAsync<McpException>(() => ActionTools().CreateNightAsync(
            creator.Object, groups.Object, MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(),
            "Soirée du 26", "2026-12-26", "21:00", GroupId));

        creator.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("Soirée", "26/12/2026", "21:00")]
    [InlineData("Soirée", "2026-12-26", "21h")]
    [InlineData("   ", "2026-12-26", "21:00")]
    public async Task CreateNight_RefusesAMalformedNightBeforeCreatingIt(string title, string date, string time)
    {
        var creator = new Mock<ICreateEventHandler>();

        await Assert.ThrowsAsync<McpException>(() => ActionTools().CreateNightAsync(
            creator.Object, Mock.Of<IGetFriendGroupHandler>(), MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(),
            title, date, time));

        creator.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CreateNight_IsRefusedToAConnectionThatOnlyReads()
    {
        SignInWith(AssistantScopes.Read);
        var creator = new Mock<ICreateEventHandler>();

        var error = await Assert.ThrowsAsync<McpException>(() => ActionTools().CreateNightAsync(
            creator.Object, Mock.Of<IGetFriendGroupHandler>(), MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(),
            "Soirée du 26", "2026-12-26", "21:00"));

        Assert.StartsWith("The user only allowed reading.", error.Message);
        creator.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task DrawWinner_DrawsTheNextWinnerThenTellsTheParticipants_AndShowsTheCard()
    {
        var wheel = new Mock<ILaunchWheelHandler>(MockBehavior.Strict);
        var announce = new Mock<IAnnounceWheelWinnerHandler>(MockBehavior.Strict);
        var order = new MockSequence();
        wheel.InSequence(order).Setup(h => h.HandleAsync(Slug, 1, It.IsAny<CancellationToken>())).ReturnsAsync(new WheelResponse());
        announce.InSequence(order).Setup(h => h.HandleAsync(Slug, It.IsAny<CancellationToken>())).Returns(Task.CompletedTask);

        var card = await ActionTools().DrawWinnerAsync(
            wheel.Object, announce.Object, MoviesOfTheNight(new MovieWithScoreResponse { Id = MovieId, Title = "Heat" }).Object,
            Mock.Of<IGetLetterboxdRatingHandler>(), Slug);

        Assert.Equal("draw", Assert.Single(card.Movies).WonBy);
        wheel.VerifyAll();
        announce.VerifyAll();
    }

    [Fact]
    public async Task DrawWinner_TellsNobodyWhenTheDrawIsRefused()
    {
        var wheel = new Mock<ILaunchWheelHandler>();
        wheel.Setup(h => h.HandleAsync(Slug, It.IsAny<int?>(), It.IsAny<CancellationToken>())).ThrowsAsync(Errors.HostOnly());
        var announce = new Mock<IAnnounceWheelWinnerHandler>();

        var error = await Assert.ThrowsAsync<McpException>(() => ActionTools().DrawWinnerAsync(
            wheel.Object, announce.Object, MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(), Slug));

        Assert.IsType<MoviePickerException>(error.InnerException, exactMatch: false);
        announce.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task DrawWinner_IsRefusedToAConnectionThatOnlyReads()
    {
        SignInWith(AssistantScopes.Read);
        var wheel = new Mock<ILaunchWheelHandler>();

        var error = await Assert.ThrowsAsync<McpException>(() => ActionTools().DrawWinnerAsync(
            wheel.Object, Mock.Of<IAnnounceWheelWinnerHandler>(), MoviesOfTheNight().Object, Mock.Of<IGetLetterboxdRatingHandler>(), Slug));

        Assert.StartsWith("The user only allowed reading.", error.Message);
        wheel.VerifyNoOtherCalls();
    }
}
