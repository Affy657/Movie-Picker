namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public sealed record NightSummary(
    string Slug,
    string Title,
    string Date,
    string Time,
    string Status,
    bool IAmHost,
    string? Group,
    string? Theme,
    int Participants,
    int Movies,
    IReadOnlyList<string> Winners,
    string Url);

public sealed record NightList(IReadOnlyList<NightSummary> Nights, bool HasMore);

public sealed record NightMovie(
    string MovieId,
    int TmdbId,
    string MediaType,
    string Title,
    string Year,
    string ProposedBy,
    string? Pitch,
    int Score,
    int VotesUp,
    int VotesDown,
    int? MyVote,
    IReadOnlyList<string> SeenBy,
    bool Winner,
    int? MyRatingOutOf10,
    string? PosterUrl,
    int? RuntimeMinutes,
    double? RatingOutOf10,
    bool SeenByMe,
    bool MySeenAutomatic,
    string? WonBy);

public sealed record NightDetail(
    string Slug,
    string Title,
    string Date,
    string Time,
    string Status,
    bool IAmHost,
    bool IJoined,
    string? Theme,
    IReadOnlyList<string> Participants,
    IReadOnlyList<NightMovie> Movies,
    string Url,
    string RatingSource,
    string RatingScale,
    int? MaxVotesPerPerson,
    int DrawPool,
    NightGroup? Group);

public sealed record NightGroup(string Name, IReadOnlyList<string> Members);

public sealed record GroupSummary(string Id, string Name, string MyRole, int Members);

public sealed record GroupList(IReadOnlyList<GroupSummary> Groups, IReadOnlyList<NightSummary> NextNights);

public sealed record TitleItem(int TmdbId, string MediaType, string Title, string Year, double? TmdbRating, int? RuntimeMinutes);

public sealed record GroupDetail(
    string Id,
    string Name,
    IReadOnlyList<string> Members,
    IReadOnlyList<NightSummary> UpcomingNights,
    IReadOnlyList<NightSummary> PastNights,
    IReadOnlyList<TitleItem> ToWatch,
    string Url);

public sealed record TitleList(IReadOnlyList<TitleItem> Items, long Total);

public sealed record MovieInfo(
    int TmdbId,
    string MediaType,
    string Title,
    string? OriginalTitle,
    string? ReleaseDate,
    string? Overview,
    string? Director,
    IReadOnlyList<string> Cast,
    IReadOnlyList<string> Genres,
    int? RuntimeMinutes,
    double? TmdbRating,
    IReadOnlyList<string> StreamingInFrance,
    string Url);

public sealed record ActionDone(string Message, string Url);

public sealed record Platform(string Name, string LogoUrl);

public sealed record SearchResult(
    int TmdbId,
    string MediaType,
    string Title,
    string Year,
    double? TmdbRating,
    int? RuntimeMinutes,
    string? PosterUrl,
    IReadOnlyList<Platform> Platforms,
    bool AlreadyProposed);

public sealed record ProposeTarget(string Slug, string Title, bool IJoined, string Url);

public sealed record SearchResults(IReadOnlyList<SearchResult> Items, ProposeTarget? ProposeIn, string RatingScale);
