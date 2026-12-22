using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class MovieReactionDocument : ParticipantScopedDocument
{
    [BsonElement("reaction")]
    public string Reaction { get; set; } = string.Empty;
}
