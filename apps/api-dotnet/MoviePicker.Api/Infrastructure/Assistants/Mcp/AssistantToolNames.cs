namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public static class AssistantToolNames
{
    public const string ListMyEvents = "list_my_movie_nights";
    public const string GetEvent = "get_movie_night";
    public const string ListMyGroups = "list_my_groups";
    public const string GetGroup = "get_group";
    public const string GetMyWatchlist = "get_my_watchlist";
    public const string SearchMovies = "search_movies";
    public const string GetMovie = "get_movie";
    public const string ProposeMovie = "propose_movie";
    public const string VoteForMovie = "vote_for_movie";
    public const string MarkMovieSeen = "mark_movie_seen";
    public const string RateMovie = "rate_movie";
    public const string ClearMyVote = "clear_my_vote";
    public const string UnmarkMovieSeen = "unmark_movie_seen";
    public const string CreateMovieNight = "create_movie_night";
    public const string DrawWinner = "draw_winner";

    public static readonly IReadOnlySet<string> Actions =
        new HashSet<string>(StringComparer.Ordinal) { ProposeMovie, VoteForMovie, MarkMovieSeen, RateMovie, ClearMyVote, UnmarkMovieSeen, CreateMovieNight, DrawWinner };
}
