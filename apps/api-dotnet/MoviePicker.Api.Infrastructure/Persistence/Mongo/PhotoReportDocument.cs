using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class PhotoReportDocument
{
    public const string OwnerUserIdElement = "ownerUserId";
    public const string KindElement = "kind";
    public const string PhotoKeyElement = "photoKey";
    public const string ReportersElement = "reporters";
    public const string FirstReportedAtElement = "firstReportedAt";
    public const string LastReportedAtElement = "lastReportedAt";
    public const string ReportCountElement = "reportCount";
    public const string StatusElement = "status";
    public const string DecidedAtElement = "decidedAt";
    public const string RuleElement = "rule";
    public const string NotifiedUserIdsElement = "notifiedUserIds";

    public const string OpenStatus = "open";
    public const string RemovedStatus = "removed";
    public const string DismissedStatus = "dismissed";
    public const string ObsoleteStatus = "obsolete";

    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement(OwnerUserIdElement)]
    public string OwnerUserId { get; set; } = string.Empty;

    [BsonElement(KindElement)]
    public string Kind { get; set; } = ReportedPhotos.Avatar;

    [BsonElement(PhotoKeyElement)]
    public string PhotoKey { get; set; } = string.Empty;

    [BsonElement(ReportersElement)]
    public List<PhotoReporterDocument> Reporters { get; set; } = [];

    [BsonElement(FirstReportedAtElement)]
    public DateTime FirstReportedAt { get; set; }

    [BsonElement(LastReportedAtElement)]
    public DateTime LastReportedAt { get; set; }

    [BsonElement(ReportCountElement)]
    public int ReportCount { get; set; }

    [BsonElement(StatusElement)]
    public string Status { get; set; } = OpenStatus;

    [BsonElement(DecidedAtElement)]
    [BsonIgnoreIfNull]
    public DateTime? DecidedAt { get; set; }

    [BsonElement(RuleElement)]
    [BsonIgnoreIfNull]
    public string? Rule { get; set; }

    [BsonElement(NotifiedUserIdsElement)]
    public List<string> NotifiedUserIds { get; set; } = [];

    public static string StatusOf(PhotoReportStatus status) => status switch
    {
        PhotoReportStatus.Removed => RemovedStatus,
        PhotoReportStatus.Dismissed => DismissedStatus,
        PhotoReportStatus.Obsolete => ObsoleteStatus,
        _ => OpenStatus
    };

    public PhotoReport ToDomain() => new()
    {
        Id = Id,
        OwnerUserId = OwnerUserId,
        Kind = ReportedPhotos.Parse(Kind) ?? ReportedPhotoKind.Avatar,
        PhotoKey = PhotoKey,
        Reporters = Reporters.ConvertAll(reporter => new PhotoReporter(reporter.UserId, AsUtc(reporter.FirstReportedAt))),
        FirstReportedAt = AsUtc(FirstReportedAt),
        LastReportedAt = AsUtc(LastReportedAt),
        ReportCount = ReportCount,
        Status = Status switch
        {
            RemovedStatus => PhotoReportStatus.Removed,
            DismissedStatus => PhotoReportStatus.Dismissed,
            ObsoleteStatus => PhotoReportStatus.Obsolete,
            _ => PhotoReportStatus.Open
        },
        DecidedAt = DecidedAt is { } decidedAt ? AsUtc(decidedAt) : null,
        Rule = ModerationRules.Parse(Rule),
        NotifiedUserIds = NotifiedUserIds
    };

    private static DateTimeOffset AsUtc(DateTime value) => new(DateTime.SpecifyKind(value, DateTimeKind.Utc));
}

[BsonIgnoreExtraElements]
public sealed class PhotoReporterDocument
{
    public const string UserIdElement = "userId";

    [BsonElement(UserIdElement)]
    public string UserId { get; set; } = string.Empty;

    [BsonElement(PhotoReportDocument.FirstReportedAtElement)]
    public DateTime FirstReportedAt { get; set; }
}
