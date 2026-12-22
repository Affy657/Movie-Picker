using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class EventDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("date")]
    public string Date { get; set; } = string.Empty;

    [BsonElement("time")]
    public string Time { get; set; } = string.Empty;

    [BsonElement("slug")]
    public string Slug { get; set; } = string.Empty;

    [BsonElement("recapSlug")]
    [BsonIgnoreIfNull]
    public string? RecapSlug { get; set; }

    [BsonElement("creatorUserId")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? CreatorUserId { get; set; }

    [BsonElement("creationRequestId")]
    [BsonIgnoreIfNull]
    public string? CreationRequestId { get; set; }

    [BsonElement("config")]
    [BsonIgnoreIfNull]
    public EventConfigDocument? Config { get; set; }

    [BsonElement("closedAt")]
    public DateTime? ClosedAt { get; set; }

    [BsonElement("winners")]
    [BsonIgnoreIfNull]
    public List<EventWinnerDocument>? Winners { get; set; }

    [BsonElement("winnerAnnouncedAt")]
    [BsonIgnoreIfNull]
    public DateTime? WinnerAnnouncedAt { get; set; }

    [BsonElement("watchlistCleanedAt")]
    [BsonIgnoreIfNull]
    public DateTime? WatchlistCleanedAt { get; set; }

    [BsonElement("recurrence")]
    [BsonIgnoreIfNull]
    public string? Recurrence { get; set; }

    [BsonElement("recurrenceAnchorDay")]
    [BsonIgnoreIfNull]
    public int? RecurrenceAnchorDay { get; set; }

    [BsonElement("recurrenceParentEventId")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? RecurrenceParentEventId { get; set; }

    [BsonElement("nextOccurrenceEventId")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? NextOccurrenceEventId { get; set; }

    [BsonElement("groupId")]
    [BsonIgnoreIfNull]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? GroupId { get; set; }

    [BsonElement("removedUserIds")]
    [BsonIgnoreIfNull]
    public List<string>? RemovedUserIds { get; set; }

    [BsonElement("coHostUserIds")]
    [BsonIgnoreIfNull]
    public List<string>? CoHostUserIds { get; set; }

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }

    [BsonElement("startAtUtc")]
    [BsonIgnoreIfNull]
    public DateTime? StartAtUtc { get; set; }

    [BsonElement("version")]
    public long Version { get; set; }

    [BsonElement("writeSeq")]
    public long WriteSeq { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class EventConfigDocument
{
    [BsonElement("theme")]
    [BsonIgnoreIfNull]
    public string? Theme { get; set; }

    [BsonElement("themeColor")]
    [BsonIgnoreIfNull]
    public int? ThemeColor { get; set; }

    [BsonElement("maxProposalsPerParticipant")]
    [BsonIgnoreIfNull]
    public int? MaxProposalsPerParticipant { get; set; }

    [BsonElement("maxParticipants")]
    [BsonIgnoreIfNull]
    public int? MaxParticipants { get; set; }

    [BsonElement("maxVotesPerParticipant")]
    [BsonIgnoreIfNull]
    public int? MaxVotesPerParticipant { get; set; }

    [BsonElement("wheelMode")]
    public string WheelMode { get; set; } = "weightedByVotes";

    [BsonElement("richSharePreview")]
    [BsonIgnoreIfDefault]
    public bool RichSharePreview { get; set; }

    [BsonElement("allowSeries")]
    [BsonIgnoreIfDefault]
    public bool AllowSeries { get; set; }

    [BsonElement("anonymousProposals")]
    [BsonIgnoreIfDefault]
    public bool AnonymousProposals { get; set; }

    [BsonElement("letterboxdRatings")]
    [BsonIgnoreIfDefault]
    public bool LetterboxdRatings { get; set; }

    [BsonElement("hideAdultTitles")]
    [BsonIgnoreIfDefault]
    public bool HideAdultTitles { get; set; }

    [BsonElement("maxAgeRating")]
    [BsonIgnoreIfNull]
    public int? MaxAgeRating { get; set; }

    [BsonElement("imposedTheme")]
    [BsonIgnoreIfNull]
    public ImposedThemeDocument? ImposedTheme { get; set; }

    [BsonElement("winnerCount")]
    [BsonIgnoreIfNull]
    public int? WinnerCount { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class EventWinnerDocument
{
    [BsonElement("movieId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string MovieId { get; set; } = string.Empty;

    [BsonElement("pickMethod")]
    public string PickMethod { get; set; } = "wheel";

    [BsonElement("pickedAt")]
    public DateTime PickedAt { get; set; }

    [BsonElement("runtimeMinutes")]
    [BsonIgnoreIfNull]
    public int? RuntimeMinutes { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class ImposedThemeDocument
{
    [BsonElement("genreIds")]
    public List<int> GenreIds { get; set; } = [];

    [BsonElement("yearFrom")]
    [BsonIgnoreIfNull]
    public int? YearFrom { get; set; }

    [BsonElement("yearTo")]
    [BsonIgnoreIfNull]
    public int? YearTo { get; set; }

    [BsonElement("person")]
    [BsonIgnoreIfNull]
    public ImposedPersonDocument? Person { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class ImposedPersonDocument
{
    [BsonElement("id")]
    public int Id { get; set; }

    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    [BsonElement("profileUrl")]
    [BsonIgnoreIfNull]
    public string? ProfileUrl { get; set; }

    [BsonElement("directs")]
    [BsonIgnoreIfDefault]
    public bool Directs { get; set; }

    [BsonElement("movieIds")]
    public List<int> MovieIds { get; set; } = [];

    [BsonElement("seriesIds")]
    public List<int> SeriesIds { get; set; } = [];
}
