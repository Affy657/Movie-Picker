using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IAdminAlerts
{
    Task PhotoReportedAsync(User owner, ReportedPhotoKind photo, string reportId, CancellationToken ct = default);

    Task AccountCreatedAsync(User account, CancellationToken ct = default);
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

    public Task PhotoReportedAsync(User owner, ReportedPhotoKind photo, string reportId, CancellationToken ct = default)
    {
        var push = photo == ReportedPhotoKind.Banner
            ? ServerCopy.Push.BannerPhotoReported(owner.Handle)
            : ServerCopy.Push.AvatarPhotoReported(owner.Handle);
        return AlertAsync(new Alert(UserNotificationType.PhotoReported, reportId, owner, photo, push, "photo-reported"), ct);
    }

    public Task AccountCreatedAsync(User account, CancellationToken ct = default)
    {
        if (account.IsGuest)
            return Task.CompletedTask;
        var push = ServerCopy.Push.AccountCreated(account.DisplayName);
        return AlertAsync(new Alert(UserNotificationType.AccountCreated, account.Id, account, null, push, "account-created"), ct);
    }

    private async Task AlertAsync(Alert alert, CancellationToken ct)
    {
        var recipients = _admins.AdminUserIds.Where(id => id != alert.Subject.Id).ToList();
        if (recipients.Count == 0)
            return;

        var kind = alert.Type.ToString().ToLowerInvariant();
        if (!await _quota.TryConsumeAsync(QuotaScope, kind, MaxAlertsPerDayAndKind, Day, ct))
        {
            _logger.LogWarning("AdminAlert: {Max} {Kind} alerts already sent today, {SubjectId} is only logged", MaxAlertsPerDayAndKind, kind, alert.SubjectId);
            return;
        }

        foreach (var adminId in recipients)
        {
            try
            {
                await TellAsync(adminId, alert, ct);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogError(ex, "AdminAlert: the {Kind} alert about {SubjectId} could not reach {AdminId}", kind, alert.SubjectId, adminId);
            }
        }
    }

    private async Task TellAsync(string adminId, Alert alert, CancellationToken ct)
    {
        var admin = await _users.GetByIdAsync(adminId, ct);
        if (admin is null || !admin.NotifiesOn(alert.Type))
            return;
        if (!await _dedup.TryClaimAsync(adminId, alert.Type, alert.SubjectId, NotificationDedupChannel.InApp, ct))
            return;

        var notification = new UserNotification
        {
            UserId = adminId,
            Type = alert.Type,
            ReportedPhoto = alert.Photo,
            IsRead = false,
            CreatedAt = _clock.GetUtcNow()
        }.WithActor(alert.Subject);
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
        User Subject,
        ReportedPhotoKind? Photo,
        PushText Push,
        string Tag);
}
