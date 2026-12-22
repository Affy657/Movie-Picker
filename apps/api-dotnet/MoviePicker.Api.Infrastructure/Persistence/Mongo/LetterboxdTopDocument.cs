using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class LetterboxdTopDocument
{
    [BsonId]
    public string Id { get; set; } = string.Empty;

    [BsonElement("listUpdatedAt")]
    [BsonIgnoreIfNull]
    public DateTime? ListUpdatedAt { get; set; }

    [BsonElement("refreshedAt")]
    public DateTime RefreshedAt { get; set; }

    [BsonElement("entries")]
    public List<LetterboxdTopEntryDocument> Entries { get; set; } = [];
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdTopEntryDocument
{
    [BsonElement("rank")]
    public int Rank { get; set; }

    [BsonElement("slug")]
    public string Slug { get; set; } = string.Empty;

    [BsonElement("film")]
    public LetterboxdTopFilmDocument Film { get; set; } = new();
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdFilmDocument
{
    [BsonId]
    public string Id { get; set; } = string.Empty;

    [BsonElement("film")]
    [BsonIgnoreIfNull]
    public LetterboxdTopFilmDocument? Film { get; set; }

    [BsonElement("checkedAt")]
    public DateTime CheckedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdTopFilmDocument
{
    [BsonElement("tmdbId")]
    public int TmdbId { get; set; }

    [BsonElement("year")]
    public string Year { get; set; } = string.Empty;

    [BsonElement("voteAverage")]
    [BsonIgnoreIfNull]
    public double? VoteAverage { get; set; }

    [BsonElement("runtimeMinutes")]
    [BsonIgnoreIfNull]
    public int? RuntimeMinutes { get; set; }

    [BsonElement("genreIds")]
    public List<int> GenreIds { get; set; } = [];

    [BsonElement("titleFr")]
    public string FrenchTitle { get; set; } = string.Empty;

    [BsonElement("posterPathFr")]
    [BsonIgnoreIfNull]
    public string? FrenchPosterPath { get; set; }

    [BsonElement("titleEn")]
    public string EnglishTitle { get; set; } = string.Empty;

    [BsonElement("posterPathEn")]
    [BsonIgnoreIfNull]
    public string? EnglishPosterPath { get; set; }
}
