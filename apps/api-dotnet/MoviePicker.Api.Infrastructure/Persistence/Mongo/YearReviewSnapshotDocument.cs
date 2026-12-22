using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class YearReviewSnapshotDocument
{
    [BsonId]
    public string Id { get; set; } = string.Empty;

    [BsonElement("subject")]
    public string Subject { get; set; } = string.Empty;

    [BsonElement("subjectId")]
    public string SubjectId { get; set; } = string.Empty;

    [BsonElement("year")]
    public int Year { get; set; }

    [BsonElement("filmCount")]
    public int FilmCount { get; set; }

    [BsonElement("personUserIds")]
    public List<string> PersonUserIds { get; set; } = [];

    [BsonElement("review")]
    public string Review { get; set; } = string.Empty;

    [BsonElement("frozenAt")]
    public DateTime FrozenAt { get; set; }
}
