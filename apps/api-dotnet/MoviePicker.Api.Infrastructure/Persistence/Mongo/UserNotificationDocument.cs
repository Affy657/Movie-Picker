using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class UserNotificationDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement("userId")]
    public string UserId { get; set; } = string.Empty;

    [BsonElement("type")]
    public int Type { get; set; }

    [BsonElement("actorHandle")]
    [BsonIgnoreIfNull]
    public string? ActorHandle { get; set; }

    [BsonElement("actorDisplayName")]
    [BsonIgnoreIfNull]
    public string? ActorDisplayName { get; set; }

    [BsonElement("actorAvatarId")]
    [BsonIgnoreIfNull]
    public string? ActorAvatarId { get; set; }

    [BsonElement("eventId")]
    [BsonIgnoreIfNull]
    public string? EventId { get; set; }

    [BsonElement("eventSlug")]
    [BsonIgnoreIfNull]
    public string? EventSlug { get; set; }

    [BsonElement("eventTitle")]
    [BsonIgnoreIfNull]
    public string? EventTitle { get; set; }

    [BsonElement("listId")]
    [BsonIgnoreIfNull]
    public string? ListId { get; set; }

    [BsonElement("listName")]
    [BsonIgnoreIfNull]
    public string? ListName { get; set; }

    [BsonElement("groupId")]
    [BsonIgnoreIfNull]
    public string? GroupId { get; set; }

    [BsonElement("groupName")]
    [BsonIgnoreIfNull]
    public string? GroupName { get; set; }

    [BsonElement("movieTitle")]
    [BsonIgnoreIfNull]
    public string? MovieTitle { get; set; }

    [BsonElement("tmdbId")]
    [BsonIgnoreIfNull]
    public int? TmdbId { get; set; }

    [BsonElement("mediaType")]
    [BsonIgnoreIfNull]
    public string? MediaType { get; set; }

    [BsonElement("providers")]
    [BsonIgnoreIfNull]
    public List<StreamingProviderDocument>? Providers { get; set; }

    [BsonElement("reportedPhoto")]
    [BsonIgnoreIfNull]
    public string? ReportedPhoto { get; set; }

    [BsonElement("isRead")]
    public bool IsRead { get; set; }

    [BsonElement("isWithheld")]
    [BsonIgnoreIfDefault]
    public bool IsWithheld { get; set; }

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class StreamingProviderDocument
{
    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    [BsonElement("logoPath")]
    [BsonIgnoreIfNull]
    public string? LogoPath { get; set; }
}
