using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class AdminAuditEntryDocument
{
    [BsonId]
    public long Seq { get; set; }

    [BsonElement("at")]
    public DateTime At { get; set; }

    [BsonElement("actorUserId")]
    public string ActorUserId { get; set; } = string.Empty;

    [BsonElement("action")]
    public string Action { get; set; } = string.Empty;

    [BsonElement("targetUserId")]
    [BsonIgnoreIfNull]
    public string? TargetUserId { get; set; }

    [BsonElement("reason")]
    [BsonIgnoreIfNull]
    public string? Reason { get; set; }

    [BsonElement("traceId")]
    [BsonIgnoreIfNull]
    public string? TraceId { get; set; }

    [BsonElement("previousAt")]
    [BsonIgnoreIfNull]
    public DateTime? PreviousAt { get; set; }

    [BsonElement("previousHash")]
    public string PreviousHash { get; set; } = string.Empty;

    [BsonElement("hash")]
    public string Hash { get; set; } = string.Empty;
}

[BsonIgnoreExtraElements]
public sealed class AdminAuditHeadDocument
{
    public const string SingletonId = "head";

    [BsonId]
    public string Id { get; set; } = SingletonId;

    [BsonElement("lastSeq")]
    public long LastSeq { get; set; }

    [BsonElement("lastHash")]
    public string LastHash { get; set; } = string.Empty;

    [BsonElement("lastAt")]
    public DateTime LastAt { get; set; }
}
