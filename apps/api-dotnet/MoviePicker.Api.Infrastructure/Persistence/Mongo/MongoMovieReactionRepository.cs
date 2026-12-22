using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoMovieReactionRepository : IMovieReactionRepository
{
    public const string CollectionName = "movie_reactions";

    private static readonly FilterDefinitionBuilder<MovieReactionDocument> Filter = Builders<MovieReactionDocument>.Filter;

    private readonly TransactionalCollection<MovieReactionDocument> _collection;

    public MongoMovieReactionRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<MovieReactionDocument>(CollectionName);
    }

    private static FilterDefinition<MovieReactionDocument> OneReaction(
        string eventId,
        string movieId,
        string participantId,
        MovieReactionKind reaction) =>
        Filter.And(
            Filter.Eq(x => x.EventId, eventId),
            Filter.Eq(x => x.MovieId, movieId),
            Filter.Eq(x => x.ParticipantId, participantId),
            Filter.Eq(x => x.Reaction, MovieReactionMapper.ToStored(reaction)));

    public async Task<MovieReaction> AddAsync(MovieReaction reaction, CancellationToken ct = default)
    {
        var createdAt = (reaction.CreatedAt == default ? DateTimeOffset.UtcNow : reaction.CreatedAt).UtcDateTime;
        var update = Builders<MovieReactionDocument>.Update
            .SetOnInsert(x => x.Id, ObjectId.GenerateNewId().ToString())
            .SetOnInsert(x => x.EventId, reaction.EventId)
            .SetOnInsert(x => x.MovieId, reaction.MovieId)
            .SetOnInsert(x => x.ParticipantId, reaction.ParticipantId)
            .SetOnInsert(x => x.Reaction, MovieReactionMapper.ToStored(reaction.Reaction))
            .SetOnInsert(x => x.CreatedAt, createdAt)
            .SetOnInsert(x => x.UpdatedAt, createdAt);
        var options = new FindOneAndUpdateOptions<MovieReactionDocument>
        {
            IsUpsert = true,
            ReturnDocument = ReturnDocument.After
        };

        var doc = await _collection.FindOneAndUpdateAsync(
            OneReaction(reaction.EventId, reaction.MovieId, reaction.ParticipantId, reaction.Reaction),
            update,
            options,
            ct);
        MovieReactionMapper.TryToDomain(doc, out var stored);
        return stored;
    }

    public async Task<bool> DeleteAsync(
        string eventId,
        string movieId,
        string participantId,
        MovieReactionKind reaction,
        CancellationToken ct = default)
    {
        var result = await _collection.DeleteOneAsync(OneReaction(eventId, movieId, participantId, reaction), ct);
        return result.DeletedCount > 0;
    }

    public async Task<long> DeleteByMovieIdsAsync(string eventId, IReadOnlyCollection<string> movieIds, CancellationToken ct = default)
    {
        if (movieIds.Count == 0)
            return 0;
        var result = await _collection.DeleteManyAsync(
            Filter.And(Filter.Eq(x => x.EventId, eventId), Filter.In(x => x.MovieId, movieIds)),
            ct);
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
        var result = await _collection.DeleteManyAsync(x => x.EventId == eventId, ct);
        return result.IsAcknowledged ? result.DeletedCount : 0;
    }

    public async Task<IReadOnlyList<MovieReaction>> ListByEventAndMovieIdsAsync(
        string eventId,
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default)
    {
        var movies = movieIds.Where(id => ObjectId.TryParse(id, out _)).Distinct().ToList();
        if (movies.Count == 0 || !ObjectId.TryParse(eventId, out _))
            return [];
        var docs = await _collection
            .Find(Filter.And(Filter.Eq(x => x.EventId, eventId), Filter.In(x => x.MovieId, movies)))
            .SortBy(x => x.CreatedAt)
            .ToListAsync(ct);
        return MovieReactionMapper.ToDomain(docs);
    }

    public async Task<IReadOnlyList<MovieReaction>> ListByParticipantIdsAsync(
        IReadOnlyCollection<string> participantIds,
        CancellationToken ct = default)
    {
        var ids = participantIds.Where(id => ObjectId.TryParse(id, out _)).Distinct().ToList();
        if (ids.Count == 0)
            return [];
        var docs = await _collection
            .Find(Filter.In(x => x.ParticipantId, ids))
            .SortBy(x => x.CreatedAt)
            .ToListAsync(ct);
        return MovieReactionMapper.ToDomain(docs);
    }
}
