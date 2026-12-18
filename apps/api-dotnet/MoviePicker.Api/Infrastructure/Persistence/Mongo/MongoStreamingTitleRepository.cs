using System.Globalization;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoStreamingTitleRepository : IStreamingTitleRepository
{
    public const string CollectionName = "streaming_titles";

    private readonly TransactionalCollection<StreamingTitleDocument> _collection;

    public MongoStreamingTitleRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<StreamingTitleDocument>(CollectionName);
    }

    public async Task<IReadOnlyList<StreamingTitle>> ListAsync(IReadOnlyCollection<MovieListTitle> titles, CancellationToken ct = default)
    {
        if (titles.Count == 0)
            return [];

        var ids = titles.Select(title => IdOf(title.TmdbId, title.MediaType)).Distinct(StringComparer.Ordinal).ToList();
        var docs = await _collection.Find(Builders<StreamingTitleDocument>.Filter.In(x => x.Id, ids)).ToListAsync(ct);
        return docs.ConvertAll(ToDomain);
    }

    public Task SaveAsync(StreamingTitle title, CancellationToken ct = default)
    {
        var doc = new StreamingTitleDocument
        {
            Id = IdOf(title.TmdbId, title.MediaType),
            TmdbId = title.TmdbId,
            MediaType = MovieMapper.MediaTypeToString(title.MediaType),
            KnownProviderIds = [.. title.KnownProviderIds],
            CheckedAt = title.CheckedAt.UtcDateTime
        };
        return _collection.ReplaceOneAsync(x => x.Id == doc.Id, doc, new ReplaceOptions { IsUpsert = true }, ct);
    }

    private static string IdOf(int tmdbId, MovieMediaType mediaType) =>
        $"{MovieMapper.MediaTypeToString(mediaType)}:{tmdbId.ToString(CultureInfo.InvariantCulture)}";

    private static StreamingTitle ToDomain(StreamingTitleDocument doc) => new()
    {
        TmdbId = doc.TmdbId,
        MediaType = MovieMapper.ParseMediaType(doc.MediaType),
        KnownProviderIds = doc.KnownProviderIds,
        CheckedAt = new DateTimeOffset(DateTime.SpecifyKind(doc.CheckedAt, DateTimeKind.Utc))
    };
}
