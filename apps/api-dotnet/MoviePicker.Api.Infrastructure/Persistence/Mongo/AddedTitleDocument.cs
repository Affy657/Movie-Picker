using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public abstract class AddedTitleDocument : TitleFactsDocument
{
    [BsonElement("addedAt")]
    public DateTime AddedAt { get; set; }

    [BsonElement("addedByUserId")]
    [BsonRepresentation(BsonType.ObjectId)]
    [BsonIgnoreIfNull]
    public string? AddedByUserId { get; set; }

    public static TDocument From<TDocument>(MovieListItem item)
        where TDocument : AddedTitleDocument, new() => new()
        {
            Title = item.Title,
            Year = item.Year,
            TmdbId = item.TmdbId,
            MediaType = MovieMapper.MediaTypeToString(item.MediaType),
            AddedAt = item.AddedAt.UtcDateTime,
            PosterPath = item.PosterPath,
            GenreIds = item.GenreIds.Count > 0 ? [.. item.GenreIds] : null,
            RuntimeMinutes = item.RuntimeMinutes,
            VoteAverage = item.VoteAverage,
            AddedByUserId = string.IsNullOrEmpty(item.AddedByUserId) ? null : item.AddedByUserId
        };

    public MovieListItem ToDomain() => new()
    {
        TmdbId = TmdbId,
        MediaType = MovieMapper.ParseMediaType(MediaType),
        Title = Title,
        Year = Year,
        PosterPath = PosterPath,
        VoteAverage = VoteAverage,
        RuntimeMinutes = RuntimeMinutes,
        GenreIds = GenreIds is { Count: > 0 } ? [.. GenreIds] : [],
        AddedAt = new DateTimeOffset(DateTime.SpecifyKind(AddedAt, DateTimeKind.Utc)),
        AddedByUserId = AddedByUserId
    };
}
