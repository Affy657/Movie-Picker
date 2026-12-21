using System.ComponentModel;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.GetMovieDetails;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.ListMovies;
using MoviePicker.Api.Application.UseCases.ListMyEvents;
using MoviePicker.Api.Application.UseCases.SearchMovies;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

[McpServerToolType]
public sealed class AssistantReadTools(AssistantToolContext context)
{
    private const int MaxNights = 20;
    private const int MaxSearchResults = 10;
    private const int MaxWatchlistItems = 50;
    private const int MaxPlatforms = 3;
    private const double LetterboxdToTen = 2;

    [McpServerTool(Name = AssistantToolNames.ListMyEvents, Title = "List my movie nights", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Lists the Movie Picker movie nights the user hosts or joined. Upcoming and ongoing nights by default, past ones with finished=true.")]
    public Task<NightList> ListMyNightsAsync(
        IListMyEventsHandler handler,
        [Description("true for past nights, false for upcoming and ongoing ones")] bool finished = false,
        [Description("Optional words to find a night by its title or a movie it showed")] string? search = null,
        [Description("How many nights to return, 20 at most")] int limit = 10,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var page = await handler.HandleAsync(
                context.UserId,
                finished ? MyEventListScope.Finished : MyEventListScope.Active,
                Math.Clamp(limit, 1, MaxNights),
                0,
                search,
                previews: false,
                ct);
            return new NightList(page.Events.Select(context.Night).ToList(), page.HasMore);
        });

    [McpServerTool(Name = AssistantToolNames.GetEvent, Title = "Get a movie night", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false, UseStructuredContent = true)]
    [McpMeta("ui", JsonValue = AssistantApp.CardMeta)]
    [Description("Gives a movie night: date, people, and every proposed movie with its votes, who has seen it, the winner and the user's own vote and rating. movieId values are needed to vote, mark seen or rate. Claude and ChatGPT show it as a card where the user can vote and mark movies seen.")]
    public Task<NightDetail> GetNightAsync(
        IGetEventDetailHandler details,
        IListMoviesForEventHandler movies,
        IGetLetterboxdRatingHandler letterboxd,
        [Description("The slug of the movie night, from list_my_movie_nights")] string slug,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var night = await details.HandleAsync(slug, ct);
            var myParticipantId = night.MyParticipant?.Id;
            var myPseudo = night.MyParticipant?.Pseudo;
            var proposed = await movies.HandleAsync(slug, AssistantToolContext.Language, myParticipantId, ct);
            var ratings = night.Config.LetterboxdRatings
                ? await LetterboxdRatingsAsync(letterboxd, proposed, ct)
                : proposed.ToDictionary(movie => movie.Id, movie => movie.VoteAverage, StringComparer.Ordinal);
            var winners = night.Winners.Select(winner => winner.MovieId).ToHashSet(StringComparer.Ordinal);
            return new NightDetail(
                night.Slug,
                night.Title,
                night.Date,
                night.Time,
                night.Lifecycle,
                night.IsHost,
                myParticipantId is not null,
                night.Config.Theme,
                night.Participants.Select(participant => participant.Pseudo).ToList(),
                proposed.Select(movie => new NightMovie(
                    movie.Id,
                    movie.TmdbId,
                    AssistantToolContext.Name(movie.MediaType),
                    movie.Title,
                    movie.Year,
                    movie.ProposerPseudo,
                    movie.PitchNote,
                    movie.Score,
                    movie.Up,
                    movie.Down,
                    movie.MyVote,
                    movie.SeenByPseudos,
                    winners.Contains(movie.Id),
                    movie.Ratings.FirstOrDefault(rating => rating.ParticipantId == myParticipantId)?.Value,
                    context.ImageUrl(movie.PosterPath),
                    movie.RuntimeMinutes,
                    ratings[movie.Id] is > 0 and var rating ? rating : null,
                    myPseudo is not null && movie.SeenByPseudos.Contains(myPseudo, StringComparer.Ordinal),
                    movie.MySeenAutomatic)).ToList(),
                context.Url(FrontRoutes.EventDetail(night.Slug)),
                night.Config.LetterboxdRatings ? "letterboxd" : "tmdb",
                await context.RatingScaleAsync(ct),
                night.Config.MaxVotesPerParticipant);
        });

    private static async Task<Dictionary<string, double?>> LetterboxdRatingsAsync(
        IGetLetterboxdRatingHandler letterboxd,
        IReadOnlyList<MovieWithScoreResponse> movies,
        CancellationToken ct)
    {
        var averages = await Task.WhenAll(movies.Select(async movie =>
            (movie.Id, Average: movie.MediaType == MovieMediaType.Movie
                ? (await letterboxd.HandleAsync(movie.TmdbId, ct)).Rating?.Average
                : null)));
        return averages.ToDictionary(
            entry => entry.Id,
            entry => entry.Average * LetterboxdToTen,
            StringComparer.Ordinal);
    }

    [McpServerTool(Name = AssistantToolNames.ListMyGroups, Title = "List my groups", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Lists the user's groups of friends and the next movie nights planned in them.")]
    public Task<GroupList> ListMyGroupsAsync(IListFriendGroupsHandler handler, CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var mine = await handler.HandleAsync(context.UserId, ct);
            return new GroupList(
                mine.Groups.Select(group => new GroupSummary(group.Id, group.Name, group.Role.ToString(), group.MemberCount)).ToList(),
                mine.NextNights.Select(context.Night).ToList());
        });

    [McpServerTool(Name = AssistantToolNames.GetGroup, Title = "Get a group", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Gives a group of friends: its members, its upcoming and past movie nights, and its shared list of movies to watch together.")]
    public Task<GroupDetail> GetGroupAsync(
        IGetFriendGroupHandler groups,
        IGetGroupWatchlistHandler watchlists,
        [Description("The id of the group, from list_my_groups")] string groupId,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var group = await groups.HandleAsync(context.UserId, groupId, ct);
            var toWatch = await watchlists.HandleAsync(context.UserId, groupId, ct);
            return new GroupDetail(
                group.Id,
                group.Name,
                group.Members.Select(member => member.DisplayName).ToList(),
                group.UpcomingNights.Select(context.Night).ToList(),
                group.PastNights.Take(MaxNights).Select(context.Night).ToList(),
                toWatch.Items.Select(item => new TitleItem(
                    item.TmdbId, AssistantToolContext.Name(item.MediaType), item.Title, item.Year, item.VoteAverage, item.RuntimeMinutes)).ToList(),
                context.Url(FrontRoutes.Group(group.Id)));
        });

    [McpServerTool(Name = AssistantToolNames.GetMyWatchlist, Title = "Get my watchlist", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = false)]
    [Description("Gives the user's personal watchlist, the movies and series they want to see, most recently added first.")]
    public Task<TitleList> GetMyWatchlistAsync(
        IGetWatchlistHandler handler,
        [Description("How many titles to return, 50 at most")] int limit = 30,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var page = await handler.HandleAsync(context.UserId, includeLetterboxd: false, 0, Math.Clamp(limit, 1, MaxWatchlistItems), ct);
            return new TitleList(
                page.Items.Select(item => new TitleItem(
                    item.TmdbId, AssistantToolContext.Name(item.MediaType), item.Title, item.Year, item.VoteAverage, item.RuntimeMinutes)).ToList(),
                page.Total);
        });

    [McpServerTool(Name = AssistantToolNames.SearchMovies, Title = "Search movies", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = true, UseStructuredContent = true)]
    [McpMeta("ui", JsonValue = AssistantApp.CardMeta)]
    [Description("Searches movies, and series when asked, by title. Returns tmdbId values to read a movie or propose it in a movie night. Give the slug of a movie night to search for it: Claude and ChatGPT then show the results as cards with a button that proposes the movie in that night.")]
    public Task<SearchResults> SearchMoviesAsync(
        ISearchMoviesHandler handler,
        IGetEventDetailHandler details,
        IListMoviesForEventHandler movies,
        [Description("Title or words to search")] string query,
        [Description("true to include TV series")] bool includeSeries = false,
        [Description("Optional slug of the movie night to propose a result in, from list_my_movie_nights")] string? slug = null,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var night = string.IsNullOrWhiteSpace(slug) ? null : slug.Trim();
            var target = night is null ? null : await details.HandleAsync(night, ct);
            HashSet<int> proposed = target is null
                ? []
                : (await movies.HandleAsync(target.Slug, AssistantToolContext.Language, target.MyParticipant?.Id, ct))
                    .Select(movie => movie.TmdbId)
                    .ToHashSet();
            var found = await handler.HandleAsync(query, night, AssistantToolContext.Language, null, includeSeries, ct);
            var items = found.Items.Take(MaxSearchResults).Select(item => new SearchResult(
                item.Id,
                AssistantToolContext.Name(item.MediaType),
                item.Title,
                item.Year,
                item.VoteAverage,
                item.RuntimeMinutes,
                context.ImageUrl(item.PosterPath),
                PlatformsOf(item.WatchProviders),
                proposed.Contains(item.Id))).ToList();
            var proposeIn = target is null
                ? null
                : new ProposeTarget(target.Slug, target.Title, target.MyParticipant is not null, context.Url(FrontRoutes.EventDetail(target.Slug)));
            return new SearchResults(items, proposeIn, await context.RatingScaleAsync(ct));
        });

    private List<Platform> PlatformsOf(IReadOnlyList<WatchProviderOfferResponse>? offers) =>
        (offers ?? [])
            .Where(offer => offer.Type == "flatrate" && !string.IsNullOrWhiteSpace(offer.LogoPath))
            .DistinctBy(offer => offer.ProviderId)
            .Take(MaxPlatforms)
            .Select(offer => new Platform(offer.Name, context.ImageUrl(offer.LogoPath)!))
            .ToList();

    [McpServerTool(Name = AssistantToolNames.GetMovie, Title = "Get a movie", ReadOnly = true, Destructive = false, Idempotent = true, OpenWorld = true)]
    [Description("Gives a movie or series: synopsis, director, cast, genres, length, rating and where to stream it in France.")]
    public Task<MovieInfo> GetMovieAsync(
        IGetMovieDetailsHandler handler,
        [Description("The TMDB id, from search_movies or a movie night")] int tmdbId,
        [Description("movie or tv")] string mediaType = "movie",
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var type = AssistantToolContext.ParseMediaType(mediaType);
            var movie = await handler.HandleAsync(tmdbId, type, AssistantToolContext.Language, ct)
                ?? throw new McpException("No movie has this id.");
            return new MovieInfo(
                movie.TmdbId,
                AssistantToolContext.Name(movie.MediaType),
                movie.Title,
                movie.OriginalTitle,
                movie.ReleaseDate,
                movie.Overview,
                movie.Director,
                movie.Cast.Take(6).ToList(),
                movie.Genres,
                movie.RuntimeMinutes,
                movie.VoteAverage,
                movie.WatchProviders.Where(offer => offer.Type == "flatrate").Select(offer => offer.Name).Distinct().ToList(),
                context.Url(FrontRoutes.MoviePage(type, movie.TmdbId.ToString(System.Globalization.CultureInfo.InvariantCulture))));
        });
}
