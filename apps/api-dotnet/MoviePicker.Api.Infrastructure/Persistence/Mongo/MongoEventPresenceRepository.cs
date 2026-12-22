using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoEventPresenceRepository : IEventPresenceRepository
{
    public const string CollectionName = "event_presence";

    private static readonly UpdateOptions Upsert = new() { IsUpsert = true };

    private readonly TransactionalCollection<EventPresenceDocument> _collection;

    public MongoEventPresenceRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<EventPresenceDocument>(CollectionName);
    }

    public async Task TouchAsync(string eventId, string participantId, DateTimeOffset seenUntil, CancellationToken ct = default)
    {
        var update = Builders<EventPresenceDocument>.Update
            .Set(x => x.ExpiresAt, seenUntil.UtcDateTime)
            .SetOnInsert(x => x.EventId, eventId)
            .SetOnInsert(x => x.ParticipantId, participantId);
        await _collection.UpdateOneAsync(ById(eventId, participantId), update, Upsert, ct);
    }

    public async Task SetProposingAsync(
        string eventId,
        string participantId,
        DateTimeOffset seenUntil,
        DateTimeOffset? proposingUntil,
        CancellationToken ct = default)
    {
        var update = Builders<EventPresenceDocument>.Update
            .Set(x => x.ExpiresAt, seenUntil.UtcDateTime)
            .SetOnInsert(x => x.EventId, eventId)
            .SetOnInsert(x => x.ParticipantId, participantId);
        update = proposingUntil is { } until
            ? update.Set(x => x.ProposingUntil, until.UtcDateTime)
            : update.Unset(x => x.ProposingUntil);
        await _collection.UpdateOneAsync(ById(eventId, participantId), update, Upsert, ct);
    }

    public async Task<PresenceSnapshot> ReadActiveAsync(
        string eventId,
        DateTimeOffset now,
        CancellationToken ct = default)
    {
        var at = now.UtcDateTime;
        var filter = Builders<EventPresenceDocument>.Filter.Eq(x => x.EventId, eventId)
            & Builders<EventPresenceDocument>.Filter.Gt(x => x.ExpiresAt, at);
        var documents = await _collection
            .Find(filter)
            .Sort(Builders<EventPresenceDocument>.Sort.Ascending(x => x.ParticipantId))
            .ToListAsync(ct);
        var participants = documents
            .Select(d => new ParticipantPresence(d.ParticipantId, d.ProposingUntil is { } until && until > at))
            .ToList();
        DateTimeOffset? changesAt = documents.Count == 0
            ? null
            : new DateTimeOffset(DateTime.SpecifyKind(documents.Min(d => NextChange(d, at)), DateTimeKind.Utc));
        return new PresenceSnapshot(participants, changesAt);
    }

    private static DateTime NextChange(EventPresenceDocument document, DateTime at) =>
        document.ProposingUntil is { } until && until > at && until < document.ExpiresAt
            ? until
            : document.ExpiresAt;

    private static FilterDefinition<EventPresenceDocument> ById(string eventId, string participantId) =>
        Builders<EventPresenceDocument>.Filter.Eq(x => x.Id, $"{eventId}:{participantId}");
}
