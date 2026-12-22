using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class StreamingTitleDocument
{
    [BsonId]
    public string Id { get; set; } = string.Empty;

    [BsonElement("tmdbId")]
    public int TmdbId { get; set; }

    [BsonElement("mediaType")]
    public string MediaType { get; set; } = string.Empty;

    [BsonElement("knownProviderIds")]
    public List<int> KnownProviderIds { get; set; } = [];

    [BsonElement("checkedAt")]
    public DateTime CheckedAt { get; set; }
}
