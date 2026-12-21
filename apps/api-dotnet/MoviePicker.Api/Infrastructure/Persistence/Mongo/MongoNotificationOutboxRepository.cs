using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoNotificationOutboxRepository : INotificationOutboxRepository
{
    public const string CollectionName = "notification_outbox";

    private static readonly FilterDefinitionBuilder<NotificationOutboxDocument> Filter = Builders<NotificationOutboxDocument>.Filter;
    private static readonly UpdateDefinitionBuilder<NotificationOutboxDocument> Update = Builders<NotificationOutboxDocument>.Update;

    private readonly TransactionalCollection<NotificationOutboxDocument> _collection;

    public MongoNotificationOutboxRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<NotificationOutboxDocument>(CollectionName);
    }

    public async Task<QueuedNotification> AddAsync(QueuedNotification notification, CancellationToken ct = default)
    {
        var document = ToDocument(notification with { Id = ObjectId.GenerateNewId().ToString() });
        await _collection.InsertOneAsync(document, cancellationToken: ct);
        return ToQueued(document);
    }

    public async Task<QueuedNotification?> GetAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return null;
        var document = await _collection.Find(Filter.Eq(x => x.Id, id)).FirstOrDefaultAsync(ct);
        return document is null ? null : ToQueued(document);
    }

    public async Task<QueuedNotification?> ClaimNextDueAsync(DateTimeOffset now, TimeSpan lease, CancellationToken ct = default)
    {
        var claimed = await _collection.FindOneAndUpdateAsync(
            Filter.Lte(x => x.AvailableAt, now.UtcDateTime),
            Update.Set(x => x.AvailableAt, (now + lease).UtcDateTime).Inc(x => x.Attempts, 1),
            new FindOneAndUpdateOptions<NotificationOutboxDocument>
            {
                Sort = Builders<NotificationOutboxDocument>.Sort.Ascending(x => x.AvailableAt),
                ReturnDocument = ReturnDocument.After
            },
            ct);
        return claimed is null ? null : ToQueued(claimed);
    }

    public async Task PostponeAsync(string id, DateTimeOffset availableAt, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return;
        await _collection.UpdateOneAsync(
            Filter.Eq(x => x.Id, id),
            Update.Set(x => x.AvailableAt, availableAt.UtcDateTime),
            cancellationToken: ct);
    }

    public async Task MarkDeliveredAsync(string id, IReadOnlyCollection<string> userIds, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _) || userIds.Count == 0)
            return;
        await _collection.UpdateOneAsync(
            Filter.Eq(x => x.Id, id),
            Update.AddToSetEach(x => x.DeliveredUserIds, userIds),
            cancellationToken: ct);
    }

    public async Task DeleteAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return;
        await _collection.DeleteOneAsync(Filter.Eq(x => x.Id, id), ct);
    }

    public async Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        var result = await _collection.DeleteManyAsync(Filter.Eq(x => x.EventId, eventId), ct);
        return result.DeletedCount;
    }

    private static NotificationOutboxDocument ToDocument(QueuedNotification notification) => new()
    {
        Id = notification.Id,
        EventId = notification.EventId,
        RecipientUserIds = notification.RecipientUserIds is null ? null : [.. notification.RecipientUserIds],
        ExceptUserId = notification.ExceptUserId,
        DeliveredUserIds = [.. notification.DeliveredUserIds],
        Inbox = UserNotificationDocumentMapper.ToDocument(notification.Inbox, ObjectId.GenerateNewId().ToString()),
        Push = new QueuedPushDocument
        {
            Title = notification.Push.Title,
            Body = notification.Push.Body,
            Tag = notification.Push.Tag,
            Url = notification.Push.Url,
            TimeToLiveSeconds = notification.Push.TimeToLive is { } timeToLive ? (int)timeToLive.TotalSeconds : null
        },
        CreatedAt = notification.CreatedAt.UtcDateTime,
        AvailableAt = notification.AvailableAt.UtcDateTime,
        Attempts = notification.Attempts
    };

    private static QueuedNotification ToQueued(NotificationOutboxDocument document) => new()
    {
        Id = document.Id,
        EventId = document.EventId,
        RecipientUserIds = document.RecipientUserIds,
        ExceptUserId = document.ExceptUserId,
        DeliveredUserIds = document.DeliveredUserIds,
        Inbox = UserNotificationDocumentMapper.ToNotification(document.Inbox) with { Id = string.Empty },
        Push = new PushMessage(
            document.Push.Title,
            document.Push.Body,
            document.Push.Tag,
            document.Push.Url,
            document.Push.TimeToLiveSeconds is { } seconds ? TimeSpan.FromSeconds(seconds) : null),
        CreatedAt = new DateTimeOffset(document.CreatedAt, TimeSpan.Zero),
        AvailableAt = new DateTimeOffset(document.AvailableAt, TimeSpan.Zero),
        Attempts = document.Attempts
    };
}
