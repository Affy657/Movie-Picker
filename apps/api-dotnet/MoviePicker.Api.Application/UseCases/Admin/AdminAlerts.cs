using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IAdminAlerts
{
    Task PhotoReportedAsync(User owner, ReportedPhotoKind photo, string reportId, string reporterId, CancellationToken ct = default);

    Task AccountCreatedAsync(User account, CancellationToken ct = default);

    Task NotificationAbandonedAsync(string queuedId, string? eventTitle, CancellationToken ct = default);

    Task ModerationEmailFailedAsync(User recipient, string notice, CancellationToken ct = default);
}

public sealed class AdminAlerts : IAdminAlerts
{
    public const string QuotaScope = "admin-alert";
    public const int MaxAlertsPerDayAndKind = 50;

    private static readonly TimeSpan Day = TimeSpan.FromDays(1);

    private readonly IAdminDirectory _admins;
    private readonly IUserRepository _users;
    private readonly IUserNotificationRepository _notifications;
    private readonly IPushSubscriptionRepository _pushSubscriptions;
    private readonly IPushNotificationSender _pushSender;
    private readonly INotificationDedupRepository _dedup;
    private readonly ISharedQuota _quota;
    private readonly TimeProvider _clock;
    private readonly ILogger<AdminAlerts> _logger;

    public AdminAlerts(
        IAdminDirectory admins,
        IUserRepository users,
        IUserNotificationRepository notifications,
        IPushSubscriptionRepository pushSubscriptions,
        IPushNotificationSender pushSender,
        INotificationDedupRepository dedup,
        ISharedQuota quota,
        TimeProvider clock,
        ILogger<AdminAlerts> logger)
    {
        _admins = admins;
        _users = users;
        _notifications = notifications;
        _pushSubscriptions = pushSubscriptions;
        _pushSender = pushSender;
        _dedup = dedup;
        _quota = quota;
        _clock = clock;
        _logger = logger;
    }

    public Task PhotoReportedAsync(User owner, ReportedPhotoKind photo, string reportId, string reporterId, CancellationToken ct = default)
    {
        var push = photo == ReportedPhotoKind.Banner
            ? ServerCopy.Push.BannerPhotoReported(owner.Handle)
            : ServerCopy.Push.AvatarPhotoReported(owner.Handle);
        return AlertAsync(
            new Alert(UserNotificationType.PhotoReported, $"{reportId}:{reporterId}", push, "photo-reported")
            {
                Actor = owner,
                Bystander = reporterId,
                Photo = photo
            },
            ct);
    }

    public Task AccountCreatedAsync(User account, CancellationToken ct = default)
    {
        if (account.IsGuest)
            return Task.CompletedTask;
        var push = ServerCopy.Push.AccountCreated(account.DisplayName);
        return AlertAsync(new Alert(UserNotificationType.AccountCreated, account.Id, push, "account-created") { Actor = account }, ct);
    }

    public Task NotificationAbandonedAsync(string queuedId, string? eventTitle, CancellationToken ct = default) =>
        AlertAsync(
            new Alert(
                UserNotificationType.NotificationFailed,
                $"{queuedId}:{_clock.GetUtcNow().ToUnixTimeMilliseconds()}",
                ServerCopy.Push.NotificationFailed(eventTitle),
                "notification-failed")
            {
                EventTitle = eventTitle,
                WaitsForThePreviousOneToBeRead = true
            },
            ct);

    public Task ModerationEmailFailedAsync(User recipient, string notice, CancellationToken ct = default)
    {
        var failure = $"{notice}:{recipient.Id}:{_clock.GetUtcNow().ToUnixTimeMilliseconds()}";
        var push = ServerCopy.Push.ModerationEmailFailed(recipient.Handle);
        return AlertAsync(new Alert(UserNotificationType.ModerationEmailFailed, failure, push, "moderation-email-failed") { Actor = recipient }, ct);
    }

    private async Task AlertAsync(Alert alert, CancellationToken ct)
    {
        var kind = alert.Type.ToString().ToLowerInvariant();
        IReadOnlyList<User> recipients;
        try
        {
            recipients = await RecipientsAsync(alert, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "AdminAlert: the administrators of the {Kind} alert about {SubjectId} could not be read", kind, alert.SubjectId);
            return;
        }
        if (recipients.Count == 0)
            return;

        if (!await _quota.TryConsumeAsync(QuotaScope, kind, MaxAlertsPerDayAndKind, Day, ct))
        {
            _logger.LogWarning("AdminAlert: {Max} {Kind} alerts already sent today, {SubjectId} is only logged", MaxAlertsPerDayAndKind, kind, alert.SubjectId);
            return;
        }

        foreach (var admin in recipients)
        {
            try
            {
                await TellAsync(admin.Id, alert, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "AdminAlert: the {Kind} alert about {SubjectId} could not reach {AdminId}", kind, alert.SubjectId, admin.Id);
            }
        }
    }

    private async Task<IReadOnlyList<User>> RecipientsAsync(Alert alert, CancellationToken ct)
    {
        var ids = _admins.AdminUserIds
            .Where(id => id != alert.Actor?.Id && id != alert.Bystander)
            .ToList();
        if (ids.Count == 0)
            return [];
        var admins = await _users.ListByIdsAsync(ids, ct);
        var listening = admins.Where(admin => admin.NotifiesOn(alert.Type)).ToList();
        if (!alert.WaitsForThePreviousOneToBeRead)
            return listening;

        var recipients = new List<User>();
        foreach (var admin in listening)
        {
            if (!await _notifications.HasUnreadAsync(admin.Id, alert.Type, ct))
                recipients.Add(admin);
        }
        return recipients;
    }

    private async Task TellAsync(string adminId, Alert alert, CancellationToken ct)
    {
        if (!await _dedup.TryClaimAsync(adminId, alert.Type, alert.SubjectId, NotificationDedupChannel.InApp, ct))
            return;

        var notification = new UserNotification
        {
            UserId = adminId,
            Type = alert.Type,
            EventTitle = alert.EventTitle,
            ReportedPhoto = alert.Photo,
            IsRead = false,
            CreatedAt = _clock.GetUtcNow()
        }.WithActor(alert.Actor);
        try
        {
            await _notifications.AddAsync(notification, ct);
        }
        catch (Exception)
        {
            await _dedup.ReleaseAsync(adminId, alert.Type, alert.SubjectId, NotificationDedupChannel.InApp, CancellationToken.None);
            throw;
        }

        var subscriptions = await _pushSubscriptions.ListByUserIdAsync(adminId, ct);
        await PushFanOut.SendToAllAsync(_pushSender, subscriptions, alert.Push.ToMessage(alert.Tag, FrontRoutes.Admin), ct);
    }

    private sealed record Alert(
        UserNotificationType Type,
        string SubjectId,
        PushText Push,
        string Tag)
    {
        public User? Actor { get; init; }
        public string? Bystander { get; init; }
        public ReportedPhotoKind? Photo { get; init; }
        public string? EventTitle { get; init; }
        public bool WaitsForThePreviousOneToBeRead { get; init; }
    }
}
