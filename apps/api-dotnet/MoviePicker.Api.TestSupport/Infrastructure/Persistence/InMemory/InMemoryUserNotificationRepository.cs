using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryUserNotificationRepository : IUserNotificationRepository
{
    private readonly ConcurrentDictionary<string, UserNotification> _store = new();

    public Task AddAsync(UserNotification notification, CancellationToken ct = default)
    {
        var id = Guid.NewGuid().ToString();
        _store[id] = notification with { Id = id };
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<UserNotification>> ListByUserIdAsync(
        string userId, int limit = 50, int offset = 0, CancellationToken ct = default)
    {
        IReadOnlyList<UserNotification> result = _store.Values
            .Where(n => n.UserId == userId && !n.IsWithheld)
            .OrderByDescending(n => n.CreatedAt)
            .Skip(offset)
            .Take(limit)
            .ToList();
        return Task.FromResult(result);
    }

    public Task<int> GetUnreadCountAsync(string userId, CancellationToken ct = default)
    {
        var count = _store.Values.Count(n => n.UserId == userId && !n.IsRead && !n.IsWithheld);
        return Task.FromResult(count);
    }

    public Task<bool> HasUnreadAsync(string userId, UserNotificationType type, CancellationToken ct = default) =>
        Task.FromResult(_store.Values.Any(n => n.UserId == userId && n.Type == type && !n.IsRead && !n.IsWithheld));

    public Task MarkAllReadAsync(string userId, CancellationToken ct = default)
    {
        foreach (var key in _store.Keys.ToList())
        {
            if (_store.TryGetValue(key, out var n) && n.UserId == userId && !n.IsRead)
                _store[key] = n with { IsRead = true };
        }
        return Task.CompletedTask;
    }

    public Task MarkReadAsync(string userId, string notificationId, CancellationToken ct = default)
    {
        if (_store.TryGetValue(notificationId, out var n) && n.UserId == userId && !n.IsRead)
            _store[notificationId] = n with { IsRead = true };
        return Task.CompletedTask;
    }

    public Task<bool> ExistsAsync(string userId, UserNotificationType type, string eventId, CancellationToken ct = default)
    {
        var exists = _store.Values.Any(n => n.UserId == userId && n.Type == type && n.EventId == eventId);
        return Task.FromResult(exists);
    }

    public Task<bool> ExistsSinceAsync(
        string userId,
        UserNotificationType type,
        string eventId,
        DateTimeOffset since,
        CancellationToken ct = default)
    {
        var exists = _store.Values.Any(n =>
            n.UserId == userId && n.Type == type && n.EventId == eventId && n.CreatedAt >= since);
        return Task.FromResult(exists);
    }

    public Task<IReadOnlySet<string>> ListUserIdsNotifiedSinceAsync(
        IReadOnlyCollection<string> userIds,
        UserNotificationType type,
        DateTimeOffset since,
        CancellationToken ct = default)
    {
        IReadOnlySet<string> notified = _store.Values
            .Where(n => userIds.Contains(n.UserId) && n.Type == type && n.CreatedAt >= since)
            .Select(n => n.UserId)
            .ToHashSet(StringComparer.Ordinal);
        return Task.FromResult(notified);
    }

    public Task<bool> ExistsFromActorAsync(
        string userId,
        UserNotificationType type,
        string actorHandle,
        CancellationToken ct = default)
    {
        var exists = _store.Values.Any(n =>
            n.UserId == userId && n.Type == type && n.ActorHandle == actorHandle);
        return Task.FromResult(exists);
    }

    public Task<IReadOnlySet<string>> ListUserIdsByTypeAndEventAsync(UserNotificationType type, string eventId, CancellationToken ct = default)
    {
        IReadOnlySet<string> result = _store.Values
            .Where(n => n.Type == type && n.EventId == eventId)
            .Select(n => n.UserId)
            .ToHashSet();
        return Task.FromResult(result);
    }

    public Task<long> AnonymizeActorAsync(string actorHandle, string anonymizedName, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(actorHandle))
            return Task.FromResult(0L);

        return Task.FromResult(RewriteActor(
            actorHandle,
            n => n with { ActorHandle = null, ActorDisplayName = anonymizedName, ActorAvatarId = null }));
    }

    public Task<long> RenameActorHandleAsync(string previousHandle, string newHandle, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(previousHandle) || string.IsNullOrWhiteSpace(newHandle))
            return Task.FromResult(0L);

        return Task.FromResult(RewriteActor(previousHandle, n => n with { ActorHandle = newHandle }));
    }

    private long RewriteActor(string actorHandle, Func<UserNotification, UserNotification> rewrite)
    {
        long count = 0;
        foreach (var (key, n) in _store.ToList())
        {
            if (n.ActorHandle == actorHandle && _store.TryUpdate(key, rewrite(n), n))
                count++;
        }

        return count;
    }

    public Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        long count = 0;
        foreach (var key in _store.Keys.ToList())
        {
            if (_store.TryGetValue(key, out var n) && n.UserId == userId && _store.TryRemove(key, out _))
                count++;
        }

        return Task.FromResult(count);
    }

    public Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        long count = 0;
        foreach (var key in _store.Keys.ToList())
        {
            if (_store.TryGetValue(key, out var n) && n.EventId == eventId && _store.TryRemove(key, out _))
                count++;
        }

        return Task.FromResult(count);
    }

    public Task<long> DeleteByListAsync(string listId, string? userId = null, CancellationToken ct = default)
    {
        var removed = _store
            .Where(entry => entry.Value.ListId == listId && (userId is null || entry.Value.UserId == userId))
            .Count(entry => _store.TryRemove(entry.Key, out _));
        return Task.FromResult((long)removed);
    }

    public Task<long> DeleteByListsAsync(IReadOnlyCollection<string> listIds, CancellationToken ct = default)
    {
        var removed = _store
            .Where(entry => entry.Value.ListId is { } listId && listIds.Contains(listId))
            .Count(entry => _store.TryRemove(entry.Key, out _));
        return Task.FromResult((long)removed);
    }

    public Task<long> DeleteByGroupAsync(string groupId, CancellationToken ct = default) =>
        RemoveWhere(notification => notification.GroupId == groupId);

    public Task<long> DeleteGroupInvitationAsync(string groupId, string userId, CancellationToken ct = default) =>
        RemoveWhere(notification => notification.GroupId == groupId
            && notification.UserId == userId
            && notification.Type == UserNotificationType.GroupInvitation);

    public Task<long> DeleteByGroupsAsync(IReadOnlyCollection<string> groupIds, CancellationToken ct = default) =>
        RemoveWhere(notification => notification.GroupId is { } groupId && groupIds.Contains(groupId));

    private Task<long> RemoveWhere(Func<UserNotification, bool> doomed)
    {
        var removed = _store
            .Where(entry => doomed(entry.Value))
            .Count(entry => _store.TryRemove(entry.Key, out _));
        return Task.FromResult((long)removed);
    }
}
