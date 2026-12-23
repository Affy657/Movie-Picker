using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface IUserNotificationRepository
{
    Task AddAsync(UserNotification notification, CancellationToken ct = default);
    Task<IReadOnlyList<UserNotification>> ListByUserIdAsync(string userId, int limit = 50, int offset = 0, CancellationToken ct = default);
    Task<int> GetUnreadCountAsync(string userId, CancellationToken ct = default);
    Task<bool> HasUnreadAsync(string userId, UserNotificationType type, CancellationToken ct = default);
    Task MarkAllReadAsync(string userId, CancellationToken ct = default);
    Task MarkReadAsync(string userId, string notificationId, CancellationToken ct = default);
    Task<bool> ExistsAsync(string userId, UserNotificationType type, string eventId, CancellationToken ct = default);
    Task<bool> ExistsSinceAsync(string userId, UserNotificationType type, string eventId, DateTimeOffset since, CancellationToken ct = default);
    Task<IReadOnlySet<string>> ListUserIdsNotifiedSinceAsync(IReadOnlyCollection<string> userIds, UserNotificationType type, DateTimeOffset since, CancellationToken ct = default);
    Task<bool> ExistsFromActorAsync(string userId, UserNotificationType type, string actorHandle, CancellationToken ct = default);
    Task<IReadOnlySet<string>> ListUserIdsByTypeAndEventAsync(UserNotificationType type, string eventId, CancellationToken ct = default);
    Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default);
    Task<long> AnonymizeActorAsync(string actorHandle, string anonymizedName, CancellationToken ct = default);
    Task<long> RenameActorHandleAsync(string previousHandle, string newHandle, CancellationToken ct = default);
    Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default);
    Task<long> DeleteByListAsync(string listId, string? userId = null, CancellationToken ct = default);
    Task<long> DeleteByListsAsync(IReadOnlyCollection<string> listIds, CancellationToken ct = default);
    Task<long> DeleteByGroupAsync(string groupId, CancellationToken ct = default);
    Task<long> DeleteGroupInvitationAsync(string groupId, string userId, CancellationToken ct = default);
    Task<long> DeleteByGroupsAsync(IReadOnlyCollection<string> groupIds, CancellationToken ct = default);
}
