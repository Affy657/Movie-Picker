using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class ServiceStatusSampleDocument
{
    [BsonId]
    public ObjectId Id { get; set; }

    [BsonElement("at")]
    public DateTime At { get; set; }

    [BsonElement("site")]
    public bool Site { get; set; }

    [BsonElement("api")]
    public bool Api { get; set; }

    [BsonElement("database")]
    public bool? Database { get; set; }

    [BsonElement("apiLatencyMs")]
    public int? ApiLatencyMs { get; set; }

    [BsonElement("version")]
    public string? Version { get; set; }
}
