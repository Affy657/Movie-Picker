using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public interface IGroupNightAnnouncer
{
    Task<GroupNightAnnouncement?> PrepareAsync(FriendGroup group, string hostUserId, Event? existingNight, CancellationToken ct = default);

    Task<QueuedNotification?> QueueAsync(GroupNightAnnouncement? announcement, Event night, CancellationToken ct = default);

    Task SendAsync(QueuedNotification? queued);
}

public sealed record GroupNightAnnouncement(FriendGroup Group, IReadOnlyList<string> Recipients, User? Host)
{
    public EventAudienceMessage MessageFor(Event night) => new(
        night.Id,
        new UserNotification
        {
            Type = UserNotificationType.GroupNight,
            EventId = night.Id,
            EventSlug = night.Slug,
            EventTitle = night.Title,
            GroupId = Group.Id,
            GroupName = Group.Name,
            IsRead = false
        }.WithActor(Host),
        ServerCopy.Push.GroupNight(Host?.DisplayName, night.Title, Group.Name)
            .ToMessage(tag: $"group-night-{night.Id}", url: FrontRoutes.EventDetail(night.Slug)));
}

public sealed class GroupNightAnnouncer : IGroupNightAnnouncer
{
    public const string HostQuotaScope = "group-night-announce";

    public const int MaxAnnouncementsPerHostPerGroupPerDay = 10;

    private static readonly TimeSpan HostQuotaWindow = TimeSpan.FromHours(24);

    private readonly EventAudienceNotifier _notifier;
    private readonly IUserRepository _users;
    private readonly IUserNotificationRepository _notifications;
    private readonly ISharedQuota _quota;
    private readonly ILogger<GroupNightAnnouncer> _logger;

    public GroupNightAnnouncer(
        EventAudienceNotifier notifier,
        IUserRepository users,
        IUserNotificationRepository notifications,
        ISharedQuota quota,
        ILogger<GroupNightAnnouncer> logger)
    {
        _notifier = notifier;
        _users = users;
        _notifications = notifications;
        _quota = quota;
        _logger = logger;
    }

    public async Task<GroupNightAnnouncement?> PrepareAsync(
        FriendGroup group,
        string hostUserId,
        Event? existingNight,
        CancellationToken ct = default)
    {
        try
        {
            return await AdmitAsync(group, hostUserId, existingNight, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Group {GroupId} will not be told about movie night {EventId}", group.Id, existingNight?.Id);
            return null;
        }
    }

    public async Task<QueuedNotification?> QueueAsync(GroupNightAnnouncement? announcement, Event night, CancellationToken ct = default) =>
        announcement is null ? null : await _notifier.QueueForUsersAsync(announcement.Recipients, announcement.MessageFor(night), ct);

    public Task SendAsync(QueuedNotification? queued) => _notifier.SendAsync(queued);

    private async Task<GroupNightAnnouncement?> AdmitAsync(FriendGroup group, string hostUserId, Event? existingNight, CancellationToken ct)
    {
        IReadOnlySet<string> told = existingNight is null
            ? new HashSet<string>(StringComparer.Ordinal)
            : await _notifications.ListUserIdsByTypeAndEventAsync(UserNotificationType.GroupNight, existingNight.Id, ct);
        var recipients = Recipients(group, hostUserId)
            .Where(userId => !told.Contains(userId) && existingNight?.HasRemoved(userId) != true)
            .ToList();
        if (recipients.Count == 0)
            return null;
        if (!await _quota.TryConsumeAsync(
                HostQuotaScope, $"{hostUserId}|{group.Id}", MaxAnnouncementsPerHostPerGroupPerDay, HostQuotaWindow, ct))
        {
            _logger.LogInformation(
                "Host {UserId} reached the daily announcements of group {GroupId}",
                LogText.SingleLine(hostUserId),
                group.Id);
            return null;
        }

        var host = await _users.GetByIdAsync(hostUserId, ct);
        return new GroupNightAnnouncement(group, recipients, host);
    }

    public static IReadOnlyList<string> Recipients(FriendGroup group, string hostUserId) =>
        group.Members
            .Select(member => member.UserId)
            .Prepend(group.OwnerId)
            .Where(userId => userId != hostUserId)
            .Distinct(StringComparer.Ordinal)
            .ToList();
}
