using Microsoft.Extensions.Logging;
using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class AdminAlertsTests
{
    private const string ReporterId = "665f00000000000000000001";

    private static readonly DateTimeOffset Now = new(2026, 12, 22, 11, 0, 0, TimeSpan.Zero);

    private sealed class ListedAdmins(params string[] ids) : IAdminDirectory
    {
        public IReadOnlyCollection<string> AdminUserIds { get; } = ids;

        public bool IsAdmin(string? userId) => userId is not null && ids.Contains(userId);
    }

    private readonly MovableClock _clock = new(Now);
    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryUserNotificationRepository _notifications = new();
    private readonly InMemoryPushSubscriptionRepository _pushSubscriptions = new();
    private readonly Mock<IPushNotificationSender> _push = new();
    private readonly List<PushMessage> _pushed = [];
    private readonly RecordingSharedQuota _quota = new();
    private readonly CapturingLogger<AdminAlerts> _logs = new();
    private readonly InMemoryNotificationDedupRepository _dedup = new();

    public AdminAlertsTests()
    {
        _push.Setup(p => p.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()))
            .Callback<PushSubscription, PushMessage, CancellationToken>((_, message, _) => _pushed.Add(message))
            .ReturnsAsync(true);
    }

    private AdminAlerts Alerts(params string[] adminIds) => AlertsWritingTo(_notifications, adminIds);

    private AdminAlerts AlertsWritingTo(IUserNotificationRepository notifications, params string[] adminIds) => new(
        new ListedAdmins(adminIds),
        _users,
        notifications,
        _pushSubscriptions,
        _push.Object,
        _dedup,
        _quota,
        _clock,
        _logs);

    private async Task<User> UserAsync(
        string handle,
        string displayName,
        Dictionary<UserNotificationType, bool>? preferences = null,
        DateTimeOffset? guestExpiresAt = null)
    {
        var user = await _users.AddAsync(new User
        {
            Email = handle + "@example.test",
            DisplayName = displayName,
            Handle = handle,
            AvatarId = "bolt",
            IsProfilePublic = true,
            GuestExpiresAt = guestExpiresAt,
            NotificationPreferences = preferences ?? [],
            CreatedAt = Now,
            UpdatedAt = Now
        });
        await _pushSubscriptions.UpsertAsync(new PushSubscription
        {
            UserId = user.Id,
            Endpoint = "https://push.example.test/" + user.Id,
            P256dh = "key",
            Auth = "auth",
            CreatedAt = Now
        });
        return user;
    }

    private async Task<UserNotification> SingleNotificationOfAsync(User user) =>
        Assert.Single(await _notifications.ListByUserIdAsync(user.Id));

    [Fact]
    public async Task PhotoReported_TellsEveryAdministratorInTheInboxAndByPush()
    {
        var admin = await UserAsync("ad", "AD");
        var owner = await UserAsync("marco_b", "Marco B.");

        await Alerts(admin.Id).PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", ReporterId);

        var notification = await SingleNotificationOfAsync(admin);
        Assert.Equal(UserNotificationType.PhotoReported, notification.Type);
        Assert.Equal("marco_b", notification.ActorHandle);
        Assert.Equal("Marco B.", notification.ActorDisplayName);
        Assert.Equal(ReportedPhotoKind.Avatar, notification.ReportedPhoto);
        Assert.False(notification.IsRead);
        Assert.Equal(Now, notification.CreatedAt);
        var pushed = Assert.Single(_pushed);
        Assert.Equal("Photo signalée", pushed.Title);
        Assert.Equal("La photo de profil de @marco_b a été signalée.", pushed.Body);
        Assert.Equal(FrontRoutes.Admin, pushed.Url);
    }

    [Fact]
    public async Task PhotoReported_Banner_NamesTheBanner()
    {
        var admin = await UserAsync("ad", "AD");
        var owner = await UserAsync("marco_b", "Marco B.");

        await Alerts(admin.Id).PhotoReportedAsync(owner, ReportedPhotoKind.Banner, "report-1", ReporterId);

        Assert.Equal(ReportedPhotoKind.Banner, (await SingleNotificationOfAsync(admin)).ReportedPhoto);
        Assert.Equal("La bannière de @marco_b a été signalée.", Assert.Single(_pushed).Body);
    }

    [Fact]
    public async Task PhotoReported_TheSameReportTwice_TellsOnlyOnce()
    {
        var admin = await UserAsync("ad", "AD");
        var owner = await UserAsync("marco_b", "Marco B.");
        var alerts = Alerts(admin.Id);

        await alerts.PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", ReporterId);
        await alerts.PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", ReporterId);

        await SingleNotificationOfAsync(admin);
        Assert.Single(_pushed);
    }

    [Fact]
    public async Task AccountCreated_TellsEveryAdministratorWhoSignedUp()
    {
        var first = await UserAsync("ad", "AD");
        var second = await UserAsync("co", "Co-admin");
        var account = await UserAsync("lea_m", "Léa Moreau");

        await Alerts(first.Id, second.Id).AccountCreatedAsync(account);

        foreach (var admin in new[] { first, second })
        {
            var notification = await SingleNotificationOfAsync(admin);
            Assert.Equal(UserNotificationType.AccountCreated, notification.Type);
            Assert.Equal("lea_m", notification.ActorHandle);
            Assert.Null(notification.ReportedPhoto);
        }
        Assert.All(_pushed, pushed =>
        {
            Assert.Equal("Nouveau compte", pushed.Title);
            Assert.Equal("Léa Moreau a créé un compte.", pushed.Body);
            Assert.Equal(FrontRoutes.Admin, pushed.Url);
        });
        Assert.Equal(2, _pushed.Count);
    }

    [Fact]
    public async Task AccountCreated_Guest_TellsNobody()
    {
        var admin = await UserAsync("ad", "AD");
        var guest = await UserAsync("invite", "Invité", guestExpiresAt: Now.AddDays(90));

        await Alerts(admin.Id).AccountCreatedAsync(guest);

        Assert.Empty(await _notifications.ListByUserIdAsync(admin.Id));
        Assert.Empty(_pushed);
        Assert.Empty(_quota.Calls);
    }

    [Fact]
    public async Task AccountCreated_TheAdministratorThemselves_IsNotToldAboutTheirOwnAccount()
    {
        var admin = await UserAsync("ad", "AD");

        await Alerts(admin.Id).AccountCreatedAsync(admin);

        Assert.Empty(await _notifications.ListByUserIdAsync(admin.Id));
        Assert.Empty(_pushed);
    }

    [Fact]
    public async Task ModerationEmailFailed_TellsWhoWasNotReached_EachTimeItHappens()
    {
        var admin = await UserAsync("ad", "AD");
        var member = await UserAsync("lea_m", "Léa Moreau");
        var alerts = Alerts(admin.Id);

        await alerts.ModerationEmailFailedAsync(member, ModerationNotices.AccountSuspendedTag);
        await alerts.ModerationEmailFailedAsync(member, ModerationNotices.AccountReactivatedTag);

        var stored = await _notifications.ListByUserIdAsync(admin.Id);
        Assert.Equal(2, stored.Count);
        Assert.All(stored, notification =>
        {
            Assert.Equal(UserNotificationType.ModerationEmailFailed, notification.Type);
            Assert.Equal("lea_m", notification.ActorHandle);
        });
        Assert.Equal("L’e-mail de modération pour @lea_m n’est pas parti.", _pushed[0].Body);
    }

    [Fact]
    public async Task Alert_AdministratorWhoTurnedTheTypeOff_GetsNothing()
    {
        var admin = await UserAsync("ad", "AD", new Dictionary<UserNotificationType, bool>
        {
            [UserNotificationType.AccountCreated] = false
        });
        var owner = await UserAsync("marco_b", "Marco B.");

        var alerts = Alerts(admin.Id);
        await alerts.AccountCreatedAsync(owner);
        await alerts.PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", ReporterId);

        var notification = await SingleNotificationOfAsync(admin);
        Assert.Equal(UserNotificationType.PhotoReported, notification.Type);
    }

    [Fact]
    public async Task Alert_AdministratorIdWithoutAccount_IsSkipped()
    {
        var admin = await UserAsync("ad", "AD");
        var account = await UserAsync("lea_m", "Léa Moreau");

        await Alerts("665f000000000000000000ff", admin.Id).AccountCreatedAsync(account);

        await SingleNotificationOfAsync(admin);
    }

    [Fact]
    public async Task Alert_NoAdministrator_ConsumesNoQuota()
    {
        var account = await UserAsync("lea_m", "Léa Moreau");

        await Alerts().AccountCreatedAsync(account);

        Assert.Empty(_quota.Calls);
    }

    [Fact]
    public async Task Alert_IsCappedPerKindAndPerDay()
    {
        var admin = await UserAsync("ad", "AD");
        var account = await UserAsync("lea_m", "Léa Moreau");
        _quota.Allows = false;

        await Alerts(admin.Id).AccountCreatedAsync(account);

        var call = Assert.Single(_quota.Calls);
        Assert.Equal(AdminAlerts.QuotaScope, call.Scope);
        Assert.Equal("accountcreated", call.Subject);
        Assert.Equal(AdminAlerts.MaxAlertsPerDayAndKind, call.Limit);
        Assert.Equal(TimeSpan.FromDays(1), call.Window);
        Assert.Empty(await _notifications.ListByUserIdAsync(admin.Id));
        Assert.Contains(_logs.Entries, entry => entry.Level == LogLevel.Warning);
    }

    [Fact]
    public async Task Alert_FailingPush_IsLoggedAndNeverThrown()
    {
        var admin = await UserAsync("ad", "AD");
        var account = await UserAsync("lea_m", "Léa Moreau");
        _push.Setup(p => p.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("push service down"));

        await Alerts(admin.Id).AccountCreatedAsync(account);

        await SingleNotificationOfAsync(admin);
        Assert.Contains(_logs.Entries, entry => entry.Level == LogLevel.Error);
    }

    [Fact]
    public async Task PhotoReported_ByAnAdministrator_TellsOnlyTheOtherAdministrators()
    {
        var reportingAdmin = await UserAsync("ad", "AD");
        var otherAdmin = await UserAsync("co_admin", "Co Admin");
        var owner = await UserAsync("marco_b", "Marco B.");

        await Alerts(reportingAdmin.Id, otherAdmin.Id).PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", reportingAdmin.Id);

        Assert.Empty(await _notifications.ListByUserIdAsync(reportingAdmin.Id));
        await SingleNotificationOfAsync(otherAdmin);
    }

    [Fact]
    public async Task PhotoReported_ReopenedByANewReporter_TellsAgain()
    {
        var admin = await UserAsync("ad", "AD");
        var owner = await UserAsync("marco_b", "Marco B.");
        var alerts = Alerts(admin.Id);

        await alerts.PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", ReporterId);
        await alerts.PhotoReportedAsync(owner, ReportedPhotoKind.Avatar, "report-1", "665f00000000000000000002");

        Assert.Equal(2, (await _notifications.ListByUserIdAsync(admin.Id)).Count);
    }

    [Fact]
    public async Task NotificationAbandoned_NamesTheMovieNightAndLeadsToTheConsole()
    {
        var admin = await UserAsync("ad", "AD");

        await Alerts(admin.Id).NotificationAbandonedAsync("queued-1", "Marathon SF");

        var notification = await SingleNotificationOfAsync(admin);
        Assert.Equal(
            (UserNotificationType.NotificationFailed, "Marathon SF", (string?)null, false),
            (notification.Type, notification.EventTitle, notification.ActorHandle, notification.IsRead));
        var pushed = Assert.Single(_pushed);
        Assert.Equal(
            ("Notification non envoyée", "Une notification de Marathon SF n’a pas pu partir.", FrontRoutes.Admin),
            (pushed.Title, pushed.Body, pushed.Url));
    }

    [Fact]
    public async Task NotificationAbandoned_WithoutATitle_StillTells()
    {
        var admin = await UserAsync("ad", "AD");

        await Alerts(admin.Id).NotificationAbandonedAsync("queued-1", null);

        Assert.Null((await SingleNotificationOfAsync(admin)).EventTitle);
        Assert.Equal("Une notification n’a pas pu partir.", Assert.Single(_pushed).Body);
    }

    [Fact]
    public async Task NotificationAbandoned_WhileThePreviousAlertIsUnread_StaysSilent()
    {
        var admin = await UserAsync("ad", "AD");
        var alerts = Alerts(admin.Id);

        await alerts.NotificationAbandonedAsync("queued-1", "Marathon SF");
        await alerts.NotificationAbandonedAsync("queued-2", "Soirée horreur");

        Assert.Equal("Marathon SF", (await SingleNotificationOfAsync(admin)).EventTitle);
        Assert.Single(_pushed);
        Assert.Single(_quota.Calls);
    }

    [Fact]
    public async Task NotificationAbandoned_OnceThePreviousAlertIsRead_TellsAgain()
    {
        var admin = await UserAsync("ad", "AD");
        var alerts = Alerts(admin.Id);

        await alerts.NotificationAbandonedAsync("queued-1", "Marathon SF");
        await _notifications.MarkAllReadAsync(admin.Id);
        _clock.Advance(TimeSpan.FromHours(1));
        await alerts.NotificationAbandonedAsync("queued-1", "Marathon SF");

        Assert.Equal(2, (await _notifications.ListByUserIdAsync(admin.Id)).Count);
        Assert.Equal(2, _pushed.Count);
    }

    [Fact]
    public async Task Alert_EveryAdministratorTurnedTheTypeOff_ConsumesNoQuota()
    {
        var admin = await UserAsync("ad", "AD", new Dictionary<UserNotificationType, bool>
        {
            [UserNotificationType.AccountCreated] = false
        });
        var account = await UserAsync("lea_m", "Léa Moreau");

        await Alerts(admin.Id).AccountCreatedAsync(account);

        Assert.Empty(_quota.Calls);
    }

    [Fact]
    public async Task Alert_InboxWriteFailingForOneAdministrator_StillTellsTheOthersAndReleasesTheClaim()
    {
        var failingAdmin = await UserAsync("ad", "AD");
        var otherAdmin = await UserAsync("co_admin", "Co Admin");
        var account = await UserAsync("lea_m", "Léa Moreau");
        var written = new List<UserNotification>();
        var notifications = new Mock<IUserNotificationRepository>();
        notifications.Setup(n => n.AddAsync(It.Is<UserNotification>(x => x.UserId == failingAdmin.Id), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("inbox down"));
        notifications.Setup(n => n.AddAsync(It.Is<UserNotification>(x => x.UserId == otherAdmin.Id), It.IsAny<CancellationToken>()))
            .Callback<UserNotification, CancellationToken>((notification, _) => written.Add(notification))
            .Returns(Task.CompletedTask);

        await AlertsWritingTo(notifications.Object, failingAdmin.Id, otherAdmin.Id).AccountCreatedAsync(account);

        Assert.Equal(otherAdmin.Id, Assert.Single(written).UserId);
        Assert.True(await _dedup.TryClaimAsync(failingAdmin.Id, UserNotificationType.AccountCreated, account.Id, NotificationDedupChannel.InApp));
        Assert.Contains(_logs.Entries, entry => entry.Level == LogLevel.Error);
    }
}
