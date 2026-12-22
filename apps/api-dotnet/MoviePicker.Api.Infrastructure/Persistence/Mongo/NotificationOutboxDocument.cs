using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class NotificationOutboxDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement("eventId")]
    public string EventId { get; set; } = string.Empty;

    [BsonElement("recipientUserIds")]
    [BsonIgnoreIfNull]
    public List<string>? RecipientUserIds { get; set; }

    [BsonElement("exceptUserId")]
    [BsonIgnoreIfNull]
    public string? ExceptUserId { get; set; }

    [BsonElement("deliveredUserIds")]
    public List<string> DeliveredUserIds { get; set; } = [];

    [BsonElement("inbox")]
    public UserNotificationDocument Inbox { get; set; } = new();

    [BsonElement("push")]
    public QueuedPushDocument Push { get; set; } = new();

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("availableAt")]
    public DateTime AvailableAt { get; set; }

    [BsonElement("attempts")]
    public int Attempts { get; set; }

    [BsonElement("lastError")]
    [BsonIgnoreIfNull]
    public string? LastError { get; set; }

    [BsonElement("failedAt")]
    [BsonIgnoreIfNull]
    public DateTime? FailedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class QueuedPushDocument
{
    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("body")]
    public string Body { get; set; } = string.Empty;

    [BsonElement("tag")]
    [BsonIgnoreIfNull]
    public string? Tag { get; set; }

    [BsonElement("url")]
    [BsonIgnoreIfNull]
    public string? Url { get; set; }

    [BsonElement("timeToLiveSeconds")]
    [BsonIgnoreIfNull]
    public int? TimeToLiveSeconds { get; set; }
}
