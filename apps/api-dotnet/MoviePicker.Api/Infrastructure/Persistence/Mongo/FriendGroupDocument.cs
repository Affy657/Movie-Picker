using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class FriendGroupDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement("ownerId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string OwnerId { get; set; } = string.Empty;

    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    [BsonElement("members")]
    public List<FriendGroupMemberDocument> Members { get; set; } = [];

    [BsonElement("invitations")]
    public List<FriendGroupInvitationDocument> Invitations { get; set; } = [];

    [BsonElement("inviteLink")]
    [BsonIgnoreIfNull]
    public FriendGroupInviteLinkDocument? InviteLink { get; set; }

    [BsonElement("availabilityPoll")]
    [BsonIgnoreIfNull]
    public AvailabilityPollDocument? AvailabilityPoll { get; set; }

    [BsonElement("watchlist")]
    [BsonIgnoreIfNull]
    public List<FriendGroupWatchItemDocument>? Watchlist { get; set; }

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class FriendGroupWatchItemDocument
{
    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("year")]
    public string Year { get; set; } = string.Empty;

    [BsonElement("tmdbId")]
    public int TmdbId { get; set; }

    [BsonElement("mediaType")]
    public string MediaType { get; set; } = MovieMapper.StoredMovieMediaType;

    [BsonElement("addedAt")]
    public DateTime AddedAt { get; set; }

    [BsonElement("posterPath")]
    [BsonIgnoreIfNull]
    public string? PosterPath { get; set; }

    [BsonElement("genreIds")]
    [BsonIgnoreIfNull]
    public List<int>? GenreIds { get; set; }

    [BsonElement("runtimeMinutes")]
    [BsonIgnoreIfNull]
    public int? RuntimeMinutes { get; set; }

    [BsonElement("voteAverage")]
    [BsonIgnoreIfNull]
    public double? VoteAverage { get; set; }

    [BsonElement("addedByUserId")]
    [BsonRepresentation(BsonType.ObjectId)]
    [BsonIgnoreIfNull]
    public string? AddedByUserId { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class FriendGroupMemberDocument
{
    [BsonElement("userId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string UserId { get; set; } = string.Empty;

    [BsonElement("joinedAt")]
    public DateTime JoinedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class FriendGroupInvitationDocument
{
    [BsonElement("userId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string UserId { get; set; } = string.Empty;

    [BsonElement("invitedAt")]
    public DateTime InvitedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class FriendGroupInviteLinkDocument
{
    [BsonElement("token")]
    public string Token { get; set; } = string.Empty;

    [BsonElement("expiresAt")]
    public DateTime ExpiresAt { get; set; }

    [BsonElement("disabled")]
    public bool Disabled { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class AvailabilityPollDocument
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("authorUserId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string AuthorUserId { get; set; } = string.Empty;

    [BsonElement("title")]
    [BsonIgnoreIfNull]
    public string? Title { get; set; }

    [BsonElement("slots")]
    public List<AvailabilitySlotDocument> Slots { get; set; } = [];

    [BsonElement("answers")]
    public List<AvailabilityAnswerDocument> Answers { get; set; } = [];

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("closesAt")]
    public DateTime ClosesAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class AvailabilitySlotDocument
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("date")]
    public string Date { get; set; } = string.Empty;

    [BsonElement("time")]
    public string Time { get; set; } = string.Empty;

    [BsonElement("note")]
    [BsonIgnoreIfNull]
    public string? Note { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class AvailabilityAnswerDocument
{
    [BsonElement("userId")]
    [BsonRepresentation(BsonType.ObjectId)]
    public string UserId { get; set; } = string.Empty;

    [BsonElement("slotId")]
    public string SlotId { get; set; } = string.Empty;

    [BsonElement("choice")]
    [BsonRepresentation(BsonType.String)]
    public AvailabilityChoice Choice { get; set; }
}
