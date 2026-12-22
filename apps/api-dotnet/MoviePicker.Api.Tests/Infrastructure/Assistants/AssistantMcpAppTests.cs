using System.Reflection;
using System.Security.Claims;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Options;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.ListMovies;
using MoviePicker.Api.Application.UseCases.SearchMovies;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Application.UseCases.VoteMovie;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Assistants.Mcp;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Assistants;

public sealed class AssistantMcpAppTests
{
    private const string UserId = "user-1";
    private const string Slug = "soiree-chez-lea";
    private const string NightTitle = "Soirée chez Léa";
    private const string ParticipantId = "64b7f0c2a1d3e4f5a6b7c8d9";
    private const string MovieId = "movie-1";
    private const string WebBase = "https://web.example";
    private const string ApiBase = "https://api.example";

    private readonly Mock<ICurrentUserAccessor> currentUser = new();
    private readonly Mock<IUserRepository> users = new();
    private readonly Mock<IGetEventDetailHandler> nights = new();
    private readonly Mock<IListMoviesForEventHandler> movies = new();
    private readonly Mock<IGetLetterboxdRatingHandler> letterboxd = new();
    private readonly DefaultHttpContext http = new();

    public AssistantMcpAppTests()
    {
        currentUser.Setup(accessor => accessor.GetUserId()).Returns(UserId);
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(Night(joined: true, letterboxdRatings: false));
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, UserId),
            new(AssistantBearerHandler.ScopeClaim, AssistantScopes.Read),
            new(AssistantBearerHandler.ScopeClaim, AssistantScopes.Write)
        };
        http.User = new ClaimsPrincipal(new ClaimsIdentity(claims, AssistantBearerHandler.SchemeName));
    }

    private AssistantToolContext Context() =>
        new(currentUser.Object, users.Object, Options.Create(new MoviePickerOptions { PublicWebBaseUrl = WebBase, PublicApiBaseUrl = ApiBase + "/" }));

    private AssistantReadTools ReadTools() => new(Context());

    private AssistantActionTools ActionTools() => new(Context(), new HttpContextAccessor { HttpContext = http }, nights.Object);

    private static EventDetailResponse Night(bool joined, bool letterboxdRatings) => new()
    {
        Slug = Slug,
        Title = NightTitle,
        Date = "2026-12-20",
        Time = "21:00",
        Lifecycle = "upcoming",
        Config = new EventConfigResponse { MaxVotesPerParticipant = 3, LetterboxdRatings = letterboxdRatings },
        MyParticipant = joined ? new ParticipantResponse { Id = ParticipantId, Pseudo = "Adrien" } : null,
        Participants = [new EventParticipantSummaryResponse { Id = ParticipantId, Pseudo = "Adrien" }]
    };

    private void ProposedMovies(params MovieWithScoreResponse[] proposed) =>
        movies
            .Setup(h => h.HandleAsync(Slug, AssistantToolContext.Language, It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(proposed);

    private static MovieWithScoreResponse Whiplash() => new()
    {
        Id = MovieId,
        TmdbId = 244786,
        Title = "Whiplash",
        Year = "2014",
        PosterPath = "/api/v1/posters/tmdb/w342/whiplash.jpg",
        RuntimeMinutes = 107,
        VoteAverage = 8.4,
        ProposerPseudo = "Léa",
        SeenByPseudos = ["Antoine", "Adrien"],
        MySeenAutomatic = true
    };

    [Fact]
    public async Task GetNight_GivesTheCardEverythingItShows()
    {
        ProposedMovies(Whiplash(), new MovieWithScoreResponse { Id = "movie-2", Title = "Parasite", PosterPath = "https://image.tmdb.org/t/p/w342/parasite.jpg" });

        var night = await ReadTools().GetNightAsync(nights.Object, movies.Object, letterboxd.Object, Slug);

        var whiplash = night.Movies[0];
        Assert.Equal(ApiBase + "/api/v1/posters/tmdb/w342/whiplash.jpg", whiplash.PosterUrl);
        Assert.Equal(107, whiplash.RuntimeMinutes);
        Assert.Equal(8.4, whiplash.RatingOutOf10);
        Assert.True(whiplash.SeenByMe);
        Assert.True(whiplash.MySeenAutomatic);
        Assert.Equal("https://image.tmdb.org/t/p/w342/parasite.jpg", night.Movies[1].PosterUrl);
        Assert.False(night.Movies[1].SeenByMe);
        Assert.Equal("tmdb", night.RatingSource);
        Assert.Equal("five", night.RatingScale);
        Assert.Equal(3, night.MaxVotesPerPerson);
        letterboxd.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task GetNight_ShowsTheLetterboxdRatingWhenTheHostChoseIt_OnTheUsersScale()
    {
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(Night(joined: true, letterboxdRatings: true));
        users.Setup(repository => repository.GetByIdAsync(UserId, It.IsAny<CancellationToken>())).ReturnsAsync(new User { Id = UserId, RatingScale = RatingScale.Ten });
        letterboxd.Setup(handler => handler.HandleAsync(It.IsAny<int>(), It.IsAny<CancellationToken>())).ReturnsAsync(new LetterboxdRatingResponse());
        letterboxd.Setup(handler => handler.HandleAsync(244786, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LetterboxdRatingResponse { Rating = new LetterboxdRatingDto { Average = 4.3 } });
        ProposedMovies(Whiplash(), new MovieWithScoreResponse { Id = "movie-2", TmdbId = 496243, Title = "Parasite", VoteAverage = 8.5 });

        var night = await ReadTools().GetNightAsync(nights.Object, movies.Object, letterboxd.Object, Slug);

        Assert.Equal("letterboxd", night.RatingSource);
        Assert.Equal("ten", night.RatingScale);
        Assert.Equal(8.6, night.Movies[0].RatingOutOf10);
        Assert.Null(night.Movies[1].RatingOutOf10);
    }

    [Fact]
    public async Task GetNight_InALetterboxdNight_GivesASeriesNoRating_AsLetterboxdHasNoPageForIt()
    {
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(Night(joined: true, letterboxdRatings: true));
        ProposedMovies(new MovieWithScoreResponse { Id = "series", TmdbId = 1396, Title = "Breaking Bad", MediaType = MovieMediaType.Tv, VoteAverage = 8.9 });

        var night = await ReadTools().GetNightAsync(nights.Object, movies.Object, letterboxd.Object, Slug);

        Assert.Null(Assert.Single(night.Movies).RatingOutOf10);
        letterboxd.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task SearchMovies_WithANight_OffersToProposeAndMarksWhatIsAlreadyIn()
    {
        ProposedMovies(new MovieWithScoreResponse { Id = MovieId, TmdbId = 23168, Title = "The Town" });
        var search = new Mock<ISearchMoviesHandler>();
        search
            .Setup(h => h.HandleAsync("casse", Slug, AssistantToolContext.Language, null, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieSearchListResponse
            {
                Items =
                [
                    new MovieSearchItemResponse
                    {
                        Id = 949,
                        Title = "Heat",
                        Year = "1995",
                        PosterPath = "https://image.tmdb.org/t/p/w154/heat.jpg",
                        VoteAverage = 8.0,
                        RuntimeMinutes = 170,
                        WatchProviders =
                        [
                            new WatchProviderOfferResponse { ProviderId = 381, Name = "Canal+", LogoPath = "https://image.tmdb.org/t/p/w92/canal.png", Type = "flatrate" },
                            new WatchProviderOfferResponse { ProviderId = 381, Name = "Canal+", LogoPath = "https://image.tmdb.org/t/p/w92/canal.png", Type = "flatrate" },
                            new WatchProviderOfferResponse { ProviderId = 2, Name = "Apple TV", LogoPath = "/apple.png", Type = "buy" }
                        ]
                    },
                    new MovieSearchItemResponse { Id = 23168, Title = "The Town", Year = "2010" }
                ]
            });

        var found = await ReadTools().SearchMoviesAsync(search.Object, nights.Object, movies.Object, "casse", slug: Slug);

        Assert.Equal(new ProposeTarget(Slug, NightTitle, true, WebBase + FrontRoutes.EventDetail(Slug)), found.ProposeIn);
        var heat = found.Items[0];
        Assert.Equal("https://image.tmdb.org/t/p/w154/heat.jpg", heat.PosterUrl);
        Assert.Equal([new Platform("Canal+", "https://image.tmdb.org/t/p/w92/canal.png")], heat.Platforms);
        Assert.False(heat.AlreadyProposed);
        Assert.True(found.Items[1].AlreadyProposed);
        Assert.Empty(found.Items[1].Platforms);
    }

    [Fact]
    public async Task SearchMovies_InANightTheUserDidNotJoin_SaysItCannotPropose()
    {
        nights.Setup(handler => handler.HandleAsync(Slug, It.IsAny<CancellationToken>())).ReturnsAsync(Night(joined: false, letterboxdRatings: false));
        ProposedMovies();
        var search = new Mock<ISearchMoviesHandler>();
        search
            .Setup(h => h.HandleAsync("heat", Slug, AssistantToolContext.Language, null, false, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieSearchListResponse());

        var found = await ReadTools().SearchMoviesAsync(search.Object, nights.Object, movies.Object, "heat", slug: Slug);

        Assert.NotNull(found.ProposeIn);
        Assert.False(found.ProposeIn.IJoined);
    }

    [Fact]
    public async Task ClearMyVote_RemovesTheUsersVote()
    {
        var handler = new Mock<IClearMovieVoteHandler>();

        var done = await ActionTools().ClearMyVoteAsync(handler.Object, Slug, MovieId);

        Assert.Equal("Vote removed.", done.Message);
        handler.Verify(h => h.HandleAsync(UserId, Slug, MovieId, ParticipantId, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task UnmarkSeen_TakesBackTheSeenMark()
    {
        var handler = new Mock<IUnmarkAsSeenHandler>();

        var done = await ActionTools().UnmarkSeenAsync(handler.Object, Slug, MovieId);

        Assert.Equal("No longer marked as seen.", done.Message);
        handler.Verify(h => h.HandleAsync(UserId, Slug, MovieId, ParticipantId, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public void AppOnlyTools_AreGatedLikeTheOtherActions()
    {
        Assert.Contains(AssistantToolNames.ClearMyVote, AssistantToolNames.Actions);
        Assert.Contains(AssistantToolNames.UnmarkMovieSeen, AssistantToolNames.Actions);
    }

    [Fact]
    public void HostTools_AreGatedLikeTheOtherActions()
    {
        Assert.Contains(AssistantToolNames.CreateMovieNight, AssistantToolNames.Actions);
        Assert.Contains(AssistantToolNames.DrawWinner, AssistantToolNames.Actions);
    }

    [Theory]
    [InlineData(AssistantToolNames.GetEvent)]
    [InlineData(AssistantToolNames.SearchMovies)]
    [InlineData(AssistantToolNames.CreateMovieNight)]
    [InlineData(AssistantToolNames.DrawWinner)]
    public void CardTools_PointToTheAppAndGiveStructuredContent(string name)
    {
        var method = ToolMethod(name);

        Assert.True(method.GetCustomAttribute<McpServerToolAttribute>()!.UseStructuredContent);
        var ui = UiMetaOf(method);
        Assert.Equal(AssistantApp.ResourceUri, ui["resourceUri"]!.GetValue<string>());
        Assert.Null(ui["visibility"]);
    }

    [Theory]
    [InlineData(AssistantToolNames.ClearMyVote)]
    [InlineData(AssistantToolNames.UnmarkMovieSeen)]
    public void CardOnlyTools_AreHiddenFromTheModel(string name)
    {
        var ui = UiMetaOf(ToolMethod(name));

        Assert.Equal(["app"], ui["visibility"]!.AsArray().Select(node => node!.GetValue<string>()));
    }

    [Fact]
    public void App_IsServedAsAnMcpAppWithTheImageOriginsItLoads()
    {
        var contents = new AssistantApp(Options.Create(new MoviePickerOptions { PublicApiBaseUrl = ApiBase + "/" })).Read();

        var html = Assert.IsType<TextResourceContents>(contents);
        Assert.Equal(AssistantApp.ResourceUri, html.Uri);
        Assert.Equal("text/html;profile=mcp-app", html.MimeType);
        Assert.StartsWith("<!doctype html>", html.Text, StringComparison.OrdinalIgnoreCase);
        var ui = html.Meta!["ui"]!;
        Assert.Equal([ApiBase, "https://image.tmdb.org"], ui["csp"]!["resourceDomains"]!.AsArray().Select(node => node!.GetValue<string>()));
        Assert.False(ui["prefersBorder"]!.GetValue<bool>());
    }

    [Fact]
    public void App_IsDeclaredAsAResourceAtItsUri()
    {
        var attribute = typeof(AssistantApp).GetMethod(nameof(AssistantApp.Read))!.GetCustomAttribute<McpServerResourceAttribute>()!;

        Assert.Equal(AssistantApp.ResourceUri, attribute.UriTemplate);
        Assert.Equal(AssistantApp.MimeType, attribute.MimeType);
    }

    private static MethodInfo ToolMethod(string name) =>
        typeof(AssistantReadTools).GetMethods().Concat(typeof(AssistantActionTools).GetMethods())
            .Single(method => method.GetCustomAttribute<McpServerToolAttribute>()?.Name == name);

    private static JsonNode UiMetaOf(MethodInfo method)
    {
        var meta = method.GetCustomAttributes<McpMetaAttribute>().Single(attribute => attribute.Name == "ui");
        return JsonNode.Parse(meta.JsonValue!)!;
    }
}
