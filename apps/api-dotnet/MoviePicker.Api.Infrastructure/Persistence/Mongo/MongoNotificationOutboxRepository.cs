using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoNotificationOutboxRepository : INotificationOutboxRepository
{
    public const string CollectionName = "notification_outbox";

    private static readonly FilterDefinitionBuilder<NotificationOutboxDocument> Filter = Builders<NotificationOutboxDocument>.Filter;
    private static readonly UpdateDefinitionBuilder<NotificationOutboxDocument> Update = Builders<NotificationOutboxDocument>.Update;
    private static readonly FilterDefinition<NotificationOutboxDocument> Pending = Filter.Eq(x => x.FailedAt, null);
    private static readonly FilterDefinition<NotificationOutboxDocument> Failed = Filter.Ne(x => x.FailedAt, null);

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
            Pending & Filter.Lte(x => x.AvailableAt, now.UtcDateTime),
            Update.Set(x => x.AvailableAt, (now + lease).UtcDateTime).Inc(x => x.Attempts, 1),
            new FindOneAndUpdateOptions<NotificationOutboxDocument>
            {
                Sort = Builders<NotificationOutboxDocument>.Sort.Ascending(x => x.AvailableAt),
                ReturnDocument = ReturnDocument.After
            },
            ct);
        return claimed is null ? null : ToQueued(claimed);
    }

    public async Task PostponeAsync(string id, DateTimeOffset availableAt, string? lastError = null, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return;
        var postponed = Update.Set(x => x.AvailableAt, availableAt.UtcDateTime);
        await _collection.UpdateOneAsync(
            Filter.Eq(x => x.Id, id),
            lastError is null ? postponed : postponed.Set(x => x.LastError, lastError),
            cancellationToken: ct);
    }

    public async Task RecordLastErrorAsync(string id, string lastError, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return;
        await _collection.UpdateOneAsync(
            Pending & Filter.Eq(x => x.Id, id),
            Update.Set(x => x.LastError, lastError),
            cancellationToken: ct);
    }

    public async Task MarkFailedAsync(string id, DateTimeOffset failedAt, int attempts, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return;
        await _collection.UpdateOneAsync(
            Filter.Eq(x => x.Id, id),
            Update.Set(x => x.FailedAt, failedAt.UtcDateTime)
                .Set(x => x.Attempts, attempts)
                .Set(x => x.AvailableAt, QueuedNotification.NeverDue.UtcDateTime),
            cancellationToken: ct);
    }

    public async Task<IReadOnlyList<QueuedNotification>> ListFailedAsync(int limit, CancellationToken ct = default)
    {
        var documents = await _collection.Find(Failed)
            .Sort(Builders<NotificationOutboxDocument>.Sort.Descending(x => x.FailedAt))
            .Limit(limit)
            .ToListAsync(ct);
        return documents.Select(ToQueued).ToList();
    }

    public async Task<QueuedNotification?> RequeueFailedAsync(
        string id,
        DateTimeOffset queuedAt,
        DateTimeOffset availableAt,
        CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return null;
        var requeued = await _collection.FindOneAndUpdateAsync(
            Failed & Filter.Eq(x => x.Id, id),
            Update.Unset(x => x.FailedAt)
                .Unset(x => x.LastError)
                .Set(x => x.Attempts, 0)
                .Set(x => x.CreatedAt, queuedAt.UtcDateTime)
                .Set(x => x.AvailableAt, availableAt.UtcDateTime),
            new FindOneAndUpdateOptions<NotificationOutboxDocument> { ReturnDocument = ReturnDocument.After },
            ct);
        return requeued is null ? null : ToQueued(requeued);
    }

    public async Task<bool> DeleteFailedAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return false;
        var result = await _collection.DeleteOneAsync(Failed & Filter.Eq(x => x.Id, id), ct);
        return result.DeletedCount > 0;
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
        Attempts = notification.Attempts,
        LastError = notification.LastError,
        FailedAt = notification.FailedAt?.UtcDateTime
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
        Attempts = document.Attempts,
        LastError = document.LastError,
        FailedAt = document.FailedAt is { } failedAt ? new DateTimeOffset(failedAt, TimeSpan.Zero) : null
    };
}
