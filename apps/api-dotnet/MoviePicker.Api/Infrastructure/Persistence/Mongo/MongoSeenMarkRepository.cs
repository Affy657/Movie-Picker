using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoSeenMarkRepository : ISeenMarkRepository
{
    private readonly TransactionalCollection<SeenMarkDocument> _collection;

    public MongoSeenMarkRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<SeenMarkDocument>("seen_marks");
    }

    public async Task<SeenMark> AddAsync(SeenMark mark, CancellationToken ct = default)
    {
        var filter = Builders<SeenMarkDocument>.Filter.And(
            Builders<SeenMarkDocument>.Filter.Eq(x => x.EventId, mark.EventId),
            Builders<SeenMarkDocument>.Filter.Eq(x => x.MovieId, mark.MovieId),
            Builders<SeenMarkDocument>.Filter.Eq(x => x.ParticipantId, mark.ParticipantId));

        var now = DateTime.UtcNow;
        var update = Builders<SeenMarkDocument>.Update
            .SetOnInsert(x => x.Id, ObjectId.GenerateNewId().ToString())
            .SetOnInsert(x => x.EventId, mark.EventId)
            .SetOnInsert(x => x.MovieId, mark.MovieId)
            .SetOnInsert(x => x.ParticipantId, mark.ParticipantId)
            .SetOnInsert(x => x.Automatic, mark.Automatic)
            .SetOnInsert(x => x.CreatedAt, now)
            .SetOnInsert(x => x.UpdatedAt, now);
        var options = new FindOneAndUpdateOptions<SeenMarkDocument>
        {
            IsUpsert = true,
            ReturnDocument = ReturnDocument.After
        };

        var doc = await _collection.FindOneAndUpdateAsync(filter, update, options, ct);
        return SeenMarkMapper.ToDomain(doc);
    }

    public async Task<bool> DeleteAsync(
        string eventId,
        string movieId,
        string participantId,
        CancellationToken ct = default)
    {
        var filter = Builders<SeenMarkDocument>.Filter.And(
            Builders<SeenMarkDocument>.Filter.Eq(x => x.EventId, eventId),
            Builders<SeenMarkDocument>.Filter.Eq(x => x.MovieId, movieId),
            Builders<SeenMarkDocument>.Filter.Eq(x => x.ParticipantId, participantId));

        var res = await _collection.DeleteOneAsync(filter, ct);
        return res.DeletedCount > 0;
    }

    public async Task<long> DeleteByMovieIdsAsync(string eventId, IReadOnlyCollection<string> movieIds, CancellationToken ct = default)
    {
        if (movieIds.Count == 0)
            return 0;
        var filter = Builders<SeenMarkDocument>.Filter.And(
            Builders<SeenMarkDocument>.Filter.Eq(x => x.EventId, eventId),
            Builders<SeenMarkDocument>.Filter.In(x => x.MovieId, movieIds));
        var result = await _collection.DeleteManyAsync(filter, ct);
        return result.DeletedCount;
    }

    public async Task DeleteByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default) =>
        await _collection.DeleteManyAsync(
            x => x.EventId == eventId && x.ParticipantId == participantId,
            cancellationToken: ct);

    public async Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(eventId))
            return 0;

        var res = await _collection.DeleteManyAsync(x => x.EventId == eventId, ct);
        return res.IsAcknowledged ? res.DeletedCount : 0;
    }

    public async Task<IReadOnlyDictionary<string, SeenMarkAggregate>> AggregateByMovieIdsAsync(
        string eventId,
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default)
    {
        if (movieIds.Count == 0)
            return new Dictionary<string, SeenMarkAggregate>();

        if (!ObjectId.TryParse(eventId, out var eventOid))
            return new Dictionary<string, SeenMarkAggregate>();

        var movieOids = new List<ObjectId>();
        foreach (var id in movieIds)
        {
            if (ObjectId.TryParse(id, out var m))
                movieOids.Add(m);
        }

        if (movieOids.Count == 0)
            return new Dictionary<string, SeenMarkAggregate>();

        var pipeline = new[]
        {
            new BsonDocument(
                "$match",
                new BsonDocument
                {
                    { "eventId", eventOid },
                    { "movieId", new BsonDocument("$in", new BsonArray(movieOids)) }
                }),
            new BsonDocument(
                "$group",
                new BsonDocument
                {
                    { "_id", "$movieId" },
                    { "count", new BsonDocument("$sum", 1) },
                    { "participantIds", new BsonDocument("$push", "$participantId") },
                    {
                        "automaticParticipantIds",
                        new BsonDocument(
                            "$push",
                            new BsonDocument(
                                "$cond",
                                new BsonArray { new BsonDocument("$eq", new BsonArray { "$automatic", true }), "$participantId", BsonNull.Value }))
                    }
                })
        };

        using var cursor = await _collection.AggregateAsync<BsonDocument>(pipeline, cancellationToken: ct);
        var results = await cursor.ToListAsync(ct);
        var byMovie = new Dictionary<string, SeenMarkAggregate>();

        foreach (var r in results)
        {
            var movieIdStr = r["_id"].AsObjectId.ToString();
            var count = r["count"].ToInt32();
            var pids = r["participantIds"].AsBsonArray.Select(v => v.AsObjectId.ToString()).Distinct().ToList();
            var automatic = r["automaticParticipantIds"].AsBsonArray
                .Where(v => v.IsObjectId)
                .Select(v => v.AsObjectId.ToString())
                .Distinct()
                .ToList();
            byMovie[movieIdStr] = new SeenMarkAggregate(count, pids, automatic);
        }

        return byMovie;
    }

    public async Task<int> CountByParticipantIdsAsync(IReadOnlyCollection<string> participantIds, CancellationToken ct = default)
    {
        if (participantIds.Count == 0)
            return 0;

        var ids = participantIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (ids.Count == 0)
            return 0;

        var filter = Builders<SeenMarkDocument>.Filter.In(x => x.ParticipantId, ids);
        var c = await _collection.CountDocumentsAsync(filter, cancellationToken: ct);
        return (int)c;
    }

    public async Task<IReadOnlyList<SeenMark>> ListByParticipantIdsAsync(IReadOnlyCollection<string> participantIds, CancellationToken ct = default)
    {
        if (participantIds.Count == 0)
            return [];

        var ids = participantIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (ids.Count == 0)
            return [];

        var filter = Builders<SeenMarkDocument>.Filter.In(x => x.ParticipantId, ids);
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return docs.ConvertAll(SeenMarkMapper.ToDomain);
    }

    public async Task<IReadOnlyList<SeenMark>> ListByEventAndMovieIdsAsync(
        IReadOnlyCollection<string> eventIds,
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default)
    {
        var events = eventIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        var movies = movieIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (events.Count == 0 || movies.Count == 0)
            return [];

        var filter = Builders<SeenMarkDocument>.Filter.And(
            Builders<SeenMarkDocument>.Filter.In(x => x.EventId, events),
            Builders<SeenMarkDocument>.Filter.In(x => x.MovieId, movies));
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return docs.ConvertAll(SeenMarkMapper.ToDomain);
    }
}
