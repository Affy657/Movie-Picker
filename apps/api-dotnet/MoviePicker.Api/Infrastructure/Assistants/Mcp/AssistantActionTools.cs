using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using System.Globalization;
using ModelContextProtocol;
using ModelContextProtocol.Server;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.AddMovie;
using MoviePicker.Api.Application.UseCases.AnnounceWheelWinner;
using MoviePicker.Api.Application.UseCases.CreateEvent;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.GetMovieDetails;
using MoviePicker.Api.Application.UseCases.LaunchWheel;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.ListMovies;
using MoviePicker.Api.Application.UseCases.MovieRatings;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Application.UseCases.VoteMovie;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

[McpServerToolType]
public sealed class AssistantActionTools(
    AssistantToolContext context,
    IHttpContextAccessor httpContext,
    IGetEventDetailHandler nights)
{
    [McpServerTool(Name = AssistantToolNames.ProposeMovie, Title = "Propose a movie", ReadOnly = false, Destructive = true, Idempotent = false, OpenWorld = false)]
    [Description("Proposes a movie or series in a movie night the user joined, in their name. Ask the user before proposing.")]
    public Task<ActionDone> ProposeMovieAsync(
        IGetMovieDetailsHandler movies,
        IAddMovieHandler handler,
        [Description("The slug of the movie night")] string slug,
        [Description("The TMDB id, from search_movies")] int tmdbId,
        [Description("movie or tv")] string mediaType = "movie",
        [Description("Optional short pitch shown with the movie, 140 characters at most")] string? pitch = null,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var participantId = await RequireActionsAndJoinedAsync(slug, ct);
            var type = AssistantToolContext.ParseMediaType(mediaType);
            var movie = await movies.HandleAsync(tmdbId, type, AssistantToolContext.Language, ct)
                ?? throw new McpException("No movie has this id.");
            var request = new AddMovieRequest
            {
                TmdbId = tmdbId,
                MediaType = type,
                Title = movie.Title,
                Year = movie.ReleaseDate is { Length: >= 4 } date ? date[..4] : string.Empty,
                PitchNote = string.IsNullOrWhiteSpace(pitch) ? null : pitch.Trim(),
                ParticipantId = participantId
            };
            Validate(request);
            var added = await handler.HandleAsync(context.UserId, slug, request, ct);
            return Done($"{added.Title} is proposed.", slug);
        });

    [McpServerTool(Name = AssistantToolNames.VoteForMovie, Title = "Vote for a movie", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description("Votes for or against a movie proposed in a movie night, in the user's name. Ask the user before voting.")]
    public Task<ActionDone> VoteAsync(
        IVoteMovieHandler handler,
        [Description("The slug of the movie night")] string slug,
        [Description("The movieId, from get_movie_night")] string movieId,
        [Description("up to vote for, down to vote against")] string vote = "up",
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var participantId = await RequireActionsAndJoinedAsync(slug, ct);
            var value = string.Equals(vote, "down", StringComparison.OrdinalIgnoreCase) ? -1 : 1;
            await handler.HandleAsync(context.UserId, slug, movieId, new VoteRequest { ParticipantId = participantId, Value = value }, ct);
            return Done(value > 0 ? "Vote for recorded." : "Vote against recorded.", slug);
        });

    [McpServerTool(Name = AssistantToolNames.MarkMovieSeen, Title = "Mark a movie as seen", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description("Tells the movie night that the user has already seen one of its proposed movies.")]
    public Task<ActionDone> MarkSeenAsync(
        IMarkAsSeenHandler handler,
        [Description("The slug of the movie night")] string slug,
        [Description("The movieId, from get_movie_night")] string movieId,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var participantId = await RequireActionsAndJoinedAsync(slug, ct);
            await handler.HandleAsync(context.UserId, slug, movieId, new MarkAsSeenRequest { ParticipantId = participantId }, ct);
            return Done("Marked as seen.", slug);
        });

    [McpServerTool(Name = AssistantToolNames.RateMovie, Title = "Rate a movie", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [Description("Rates the movie watched at a finished movie night, out of 5 stars with half stars, in the user's name. Ask the user for the rating.")]
    public Task<ActionDone> RateAsync(
        ISetMovieRatingHandler handler,
        [Description("The slug of the movie night")] string slug,
        [Description("The movieId of the watched movie, from get_movie_night")] string movieId,
        [Description("Stars from 0.5 to 5, by half stars")] double stars,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var value = (int)Math.Round(stars * 2, MidpointRounding.AwayFromZero);
            if (!MovieRating.IsValidValue(value))
                throw new McpException("A rating goes from 0.5 to 5 stars.");
            var participantId = await RequireActionsAndJoinedAsync(slug, ct);
            await handler.HandleAsync(context.UserId, slug, movieId, new SetMovieRatingRequest { ParticipantId = participantId, Value = value }, ct);
            return Done($"Rated {(value / 2.0).ToString(CultureInfo.InvariantCulture)} out of 5.", slug);
        });

    [McpServerTool(Name = AssistantToolNames.ClearMyVote, Title = "Remove my vote", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [McpMeta("ui", JsonValue = AssistantApp.CardOnlyMeta)]
    [Description("Removes the user's vote on a movie of a movie night. Only the Movie Picker card calls it, when the user taps their vote again.")]
    public Task<ActionDone> ClearMyVoteAsync(
        IClearMovieVoteHandler handler,
        [Description("The slug of the movie night")] string slug,
        [Description("The movieId, from get_movie_night")] string movieId,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var participantId = await RequireActionsAndJoinedAsync(slug, ct);
            await handler.HandleAsync(context.UserId, slug, movieId, participantId, ct);
            return Done("Vote removed.", slug);
        });

    [McpServerTool(Name = AssistantToolNames.UnmarkMovieSeen, Title = "Unmark a movie as seen", ReadOnly = false, Destructive = true, Idempotent = true, OpenWorld = false)]
    [McpMeta("ui", JsonValue = AssistantApp.CardOnlyMeta)]
    [Description("Takes back the user's seen mark on a movie of a movie night. Only the Movie Picker card calls it, when the user taps the seen button again.")]
    public Task<ActionDone> UnmarkSeenAsync(
        IUnmarkAsSeenHandler handler,
        [Description("The slug of the movie night")] string slug,
        [Description("The movieId, from get_movie_night")] string movieId,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            var participantId = await RequireActionsAndJoinedAsync(slug, ct);
            await handler.HandleAsync(context.UserId, slug, movieId, participantId, ct);
            return Done("No longer marked as seen.", slug);
        });

    [McpServerTool(Name = AssistantToolNames.CreateMovieNight, Title = "Create a movie night", ReadOnly = false, Destructive = true, Idempotent = false, OpenWorld = false, UseStructuredContent = true)]
    [McpMeta("ui", JsonValue = AssistantApp.CardMeta)]
    [Description("Creates a movie night hosted by the user, alone or in one of their groups, whose members are then told about it. Ask the user before creating, with the title, date, time and group. Its settings can be changed later in Movie Picker. Claude and ChatGPT show the new night as a card; give the user its url to share.")]
    public Task<NightDetail> CreateNightAsync(
        ICreateEventHandler creator,
        IGetFriendGroupHandler groups,
        IListMoviesForEventHandler movies,
        IGetLetterboxdRatingHandler letterboxd,
        [Description("A short title, 200 characters at most, like Soirée chez Léa")] string title,
        [Description("The day, as YYYY-MM-DD")] string date,
        [Description("The start time, as HH:mm on 24 hours")] string time,
        [Description("Optional id of one of the user's groups, from list_my_groups")] string? groupId = null,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            RequireActions();
            var request = new CreateEventRequest
            {
                Title = title.Trim(),
                Date = date.Trim(),
                Time = time.Trim(),
                GroupId = string.IsNullOrWhiteSpace(groupId) ? null : groupId.Trim()
            };
            Validate(request);
            var group = request.GroupId is null ? null : await GroupOfAsync(groups, request.GroupId, ct);
            var created = await creator.HandleAsync(request, context.UserId, ct);
            return await new AssistantNightCard(context, nights, movies, letterboxd).ReadAsync(created.Slug, group, ct);
        });

    [McpServerTool(Name = AssistantToolNames.DrawWinner, Title = "Draw the winner", ReadOnly = false, Destructive = true, Idempotent = false, OpenWorld = false, UseStructuredContent = true)]
    [McpMeta("ui", JsonValue = AssistantApp.CardMeta)]
    [Description("Draws the winning movie of a movie night the user hosts, among its proposed movies, then tells its participants. Ask the user before drawing. When the night expects several winners, each call draws the next one. Claude and ChatGPT show the night as a card with the winner.")]
    public Task<NightDetail> DrawWinnerAsync(
        ILaunchWheelHandler wheel,
        IAnnounceWheelWinnerHandler announce,
        IListMoviesForEventHandler movies,
        IGetLetterboxdRatingHandler letterboxd,
        [Description("The slug of the movie night")] string slug,
        CancellationToken ct = default) =>
        AssistantToolContext.RunAsync(async () =>
        {
            RequireActions();
            var night = await nights.HandleAsync(slug, ct);
            await wheel.HandleAsync(slug, night.Winners.Count, ct);
            await announce.HandleAsync(slug, ct);
            return await new AssistantNightCard(context, nights, movies, letterboxd).ReadAsync(slug, group: null, ct);
        });

    private async Task<NightGroup> GroupOfAsync(IGetFriendGroupHandler groups, string groupId, CancellationToken ct)
    {
        var group = await groups.HandleAsync(context.UserId, groupId, ct);
        return new NightGroup(
            group.Name,
            group.Members.Where(member => member.UserId != context.UserId).Select(member => member.DisplayName).ToList());
    }

    private void RequireActions()
    {
        if (httpContext.HttpContext?.User is not { } user || !AssistantBearerHandler.Allows(user, AssistantScopes.Write))
            throw new McpException("The user only allowed reading. They can allow actions by connecting Movie Picker again.");
    }

    private async Task<string> RequireActionsAndJoinedAsync(string slug, CancellationToken ct)
    {
        RequireActions();
        var night = await nights.HandleAsync(slug, ct);
        return night.MyParticipant?.Id
            ?? throw new McpException("The user has not joined this movie night. They can join it from its link in Movie Picker.");
    }

    private ActionDone Done(string message, string slug) => new(message, context.Url(FrontRoutes.EventDetail(slug)));

    private static void Validate(object request)
    {
        var problems = new List<ValidationResult>();
        if (!Validator.TryValidateObject(request, new ValidationContext(request), problems, validateAllProperties: true))
            throw new McpException(string.Join(" ", problems.Select(problem => problem.ErrorMessage)));
    }
}
