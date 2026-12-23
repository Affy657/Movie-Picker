using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class LetterboxdImportDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement("userId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string UserId { get; set; } = string.Empty;

    [BsonElement("kind")]
    [BsonRepresentation(BsonType.String)]
    public LetterboxdImportKind Kind { get; set; }

    [BsonElement("automatic")]
    public bool Automatic { get; set; }

    [BsonElement("username")]
    [BsonIgnoreIfNull]
    public string? Username { get; set; }

    [BsonElement("status")]
    [BsonRepresentation(BsonType.String)]
    public LetterboxdImportStatus Status { get; set; }

    [BsonElement("phase")]
    [BsonRepresentation(BsonType.String)]
    public LetterboxdImportPhase Phase { get; set; }

    [BsonElement("films")]
    public List<LetterboxdQueuedFilmDocument> Films { get; set; } = [];

    [BsonElement("done")]
    public int Done { get; set; }

    [BsonElement("total")]
    public int Total { get; set; }

    [BsonElement("lists")]
    public List<LetterboxdListTallyDocument> Lists { get; set; } = [];

    [BsonElement("step")]
    public int Step { get; set; }

    [BsonElement("attempts")]
    public int Attempts { get; set; }

    [BsonElement("leaseUntil")]
    public DateTime? LeaseUntil { get; set; }

    [BsonElement("nextAttemptAt")]
    public DateTime? NextAttemptAt { get; set; }

    [BsonElement("error")]
    public string? Error { get; set; }

    [BsonElement("startedAt")]
    public DateTime StartedAt { get; set; }

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }

    [BsonElement("finishedAt")]
    public DateTime? FinishedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdQueuedFilmDocument
{
    [BsonElement("row")]
    public int RowIndex { get; set; }

    [BsonElement("target")]
    [BsonRepresentation(BsonType.String)]
    public LetterboxdImportTarget Target { get; set; }

    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("year")]
    public string Year { get; set; } = string.Empty;

    [BsonElement("slug")]
    [BsonIgnoreIfNull]
    public string? Slug { get; set; }

    [BsonElement("rating")]
    [BsonIgnoreIfNull]
    public int? Rating { get; set; }

    [BsonElement("watchedOn")]
    [BsonIgnoreIfNull]
    public string? WatchedOn { get; set; }

    [BsonElement("tmdbId")]
    [BsonIgnoreIfNull]
    public int? TmdbId { get; set; }

    [BsonElement("keepOnWatchlist")]
    [BsonIgnoreIfDefault]
    public bool KeepOnWatchlist { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdListTallyDocument
{
    [BsonElement("target")]
    [BsonRepresentation(BsonType.String)]
    public LetterboxdImportTarget Target { get; set; }

    [BsonElement("requested")]
    public bool Requested { get; set; }

    [BsonElement("added")]
    public int Added { get; set; }

    [BsonElement("removed")]
    public int Removed { get; set; }

    [BsonElement("alreadyPresent")]
    public int AlreadyPresent { get; set; }

    [BsonElement("unmatchedTitles")]
    public List<string> UnmatchedTitles { get; set; } = [];

    [BsonElement("pendingChoices")]
    public List<LetterboxdPendingChoiceDocument> PendingChoices { get; set; } = [];

    [BsonElement("departedSlugs")]
    public List<string> DepartedSlugs { get; set; } = [];

    [BsonElement("totalOnLetterboxd")]
    public int TotalOnLetterboxd { get; set; }

    [BsonElement("totalTruncated")]
    public int TotalTruncated { get; set; }

    [BsonElement("partial")]
    [BsonIgnoreIfDefault]
    public bool Partial { get; set; }

    [BsonElement("error")]
    [BsonIgnoreIfNull]
    public string? Error { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdPendingChoiceDocument
{
    [BsonElement("row")]
    public int RowIndex { get; set; }

    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("year")]
    public string Year { get; set; } = string.Empty;

    [BsonElement("slug")]
    [BsonIgnoreIfNull]
    public string? Slug { get; set; }

    [BsonElement("rating")]
    [BsonIgnoreIfNull]
    public int? Rating { get; set; }

    [BsonElement("watchedOn")]
    [BsonIgnoreIfNull]
    public string? WatchedOn { get; set; }

    [BsonElement("candidates")]
    public List<LetterboxdCandidateDocument> Candidates { get; set; } = [];
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdCandidateDocument
{
    [BsonElement("tmdbId")]
    public int TmdbId { get; set; }

    [BsonElement("mediaType")]
    [BsonRepresentation(BsonType.String)]
    public MovieMediaType MediaType { get; set; }

    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("year")]
    public string Year { get; set; } = string.Empty;

    [BsonElement("posterPath")]
    [BsonIgnoreIfNull]
    public string? PosterPath { get; set; }

    [BsonElement("voteAverage")]
    [BsonIgnoreIfNull]
    public double? VoteAverage { get; set; }

    [BsonElement("genreIds")]
    public List<int> GenreIds { get; set; } = [];

    [BsonElement("runtimeMinutes")]
    [BsonIgnoreIfNull]
    public int? RuntimeMinutes { get; set; }
}
