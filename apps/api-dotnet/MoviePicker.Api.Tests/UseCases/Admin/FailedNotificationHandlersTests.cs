using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class FailedNotificationHandlersTests
{
    private const string Admin = "65f0c0ffee0000000000a001";
    private const string EventId = "65f0c0ffee0000000000e001";
    private static readonly AdminNotificationDecisionRequest NoNote = new();
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 10, 0, 0, TimeSpan.Zero);

    private readonly InMemoryNotificationOutboxRepository _outbox = new();
    private readonly InMemoryEventRepository _events = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryUserNotificationRepository _inboxes = new();
    private readonly InMemoryAdminAuditRepository _audit = new();
    private readonly Mock<IPushSubscriptionRepository> _subscriptions = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly MovableClock _clock = new(Now);
    private readonly EventAudienceNotifier _audience;

    public FailedNotificationHandlersTests()
    {
        _subscriptions
            .Setup(r => r.ListByUserIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _audience = TestAudienceNotifier.Over(
            new InMemoryParticipantRepository(),
            _users,
            _subscriptions.Object,
            Mock.Of<IPushNotificationSender>(),
            _inboxes,
            _outbox,
            _clock);
    }

    private AdminAuditJournal Journal() => new(_audit, _unitOfWork, _clock, NullLogger<AdminAuditJournal>.Instance);

    private ListFailedNotificationsHandler List() => new(_outbox, _events);

    private ResendFailedNotificationHandler Resend() => new(_outbox, _events, Journal(), _audience, _clock);

    private DismissFailedNotificationHandler Dismiss() => new(_outbox, Journal());

    private async Task<string> MemberAsync(string name)
    {
        var member = await _users.AddAsync(new User
        {
            Email = $"{name}@example.test",
            DisplayName = name,
            Handle = name,
            NotificationPreferences = new Dictionary<UserNotificationType, bool>
            {
                [UserNotificationType.MovieAdded] = true,
                [UserNotificationType.EventDeleted] = true
            },
            CreatedAt = Now.AddDays(-30),
            UpdatedAt = Now.AddDays(-30)
        });
        return member.Id;
    }

    private Task<Event> NightAsync(string title = "Soirée horreur") =>
        _events.AddAsync(new EventEntityBuilder().WithId(EventId).WithSlug("soiree-horreur").WithTitle(title).Build());

    private async Task<QueuedNotification> FailedAsync(
        IReadOnlyList<string> recipients,
        DateTimeOffset failedAt,
        UserNotification? inbox = null,
        string eventId = EventId)
    {
        var queued = await _outbox.AddAsync(new QueuedNotification
        {
            EventId = eventId,
            RecipientUserIds = recipients,
            Inbox = inbox ?? new UserNotification
            {
                Type = UserNotificationType.MovieAdded,
                EventId = eventId,
                EventSlug = "soiree-horreur",
                EventTitle = "Soirée horreur",
                MovieTitle = "Alien"
            },
            Push = new PushMessage("Nouveau film", "Alien"),
            CreatedAt = failedAt.AddDays(-1),
            AvailableAt = failedAt
        });
        await _outbox.PostponeAsync(queued.Id, failedAt, NotificationFailures.Timeout);
        await _outbox.MarkFailedAsync(queued.Id, failedAt, NotificationOutboxPass.MaxAttempts);
        return (await _outbox.GetAsync(queued.Id))!;
    }

    private async Task<(string Action, string? Reason)> JournaledAsync()
    {
        var entry = Assert.Single(await _audit.ListOldestFirstAsync());
        return (entry.Action, entry.Reason);
    }

    [Fact]
    public async Task List_ShowsTheFailedNotifications_LastFailedFirst_WithWhatIsLeftToReach()
    {
        await NightAsync("Soirée frissons");
        var older = await FailedAsync(["u1", "u2", "u3"], Now.AddHours(-5));
        await _outbox.MarkDeliveredAsync(older.Id, ["u1"]);
        var newer = await FailedAsync(["u4"], Now.AddHours(-1));
        await _outbox.AddAsync(older with { Id = string.Empty, FailedAt = null });

        var page = await List().HandleAsync();

        Assert.Equal([newer.Id, older.Id], page.Items.Select(item => item.Id));
        var listed = page.Items[1];
        Assert.Equal(
            ("movieadded", EventId, "soiree-horreur", "Soirée frissons", (string?)null),
            (listed.Type, listed.EventId, listed.EventSlug, listed.EventTitle, listed.GroupName));
        Assert.Equal(
            (NotificationOutboxPass.MaxAttempts, Now.AddHours(-5), NotificationFailures.Timeout, (int?)2),
            (listed.Attempts, listed.FailedAt, listed.LastError, listed.RecipientsLeft));
    }

    [Fact]
    public async Task List_NamesAGoneNightByTheTitleItHad_WithoutALinkToIt()
    {
        await FailedAsync(
            ["u1"],
            Now,
            new UserNotification { Type = UserNotificationType.EventDeleted, EventTitle = "Soirée annulée" });

        var listed = Assert.Single((await List().HandleAsync()).Items);

        Assert.Equal(("eventdeleted", (string?)null, "Soirée annulée"), (listed.Type, listed.EventSlug, listed.EventTitle));
    }

    [Fact]
    public async Task List_CannotCountTheParticipantsLeft_OfANotificationForTheWholeNight()
    {
        await NightAsync();
        var queued = await FailedAsync(["u1"], Now);
        await _outbox.DeleteAsync(queued.Id);
        await _outbox.AddAsync(queued with { Id = string.Empty, RecipientUserIds = null });

        var listed = Assert.Single((await List().HandleAsync()).Items);

        Assert.Null(listed.RecipientsLeft);
    }

    [Fact]
    public async Task List_StopsAtFifty()
    {
        for (var i = 0; i <= ListFailedNotificationsHandler.MaxItems; i++)
            await FailedAsync(["u1"], Now.AddMinutes(-i));

        Assert.Equal(ListFailedNotificationsHandler.MaxItems, (await List().HandleAsync()).Items.Count);
    }

    [Fact]
    public async Task Resend_JournalsIt_ThenReachesOnlyTheRecipientsNotReachedYet()
    {
        await NightAsync();
        var reached = await MemberAsync("lea");
        var missed = await MemberAsync("sam");
        var failed = await FailedAsync([reached, missed], Now.AddDays(-2));
        await _outbox.MarkDeliveredAsync(failed.Id, [reached]);

        await Resend().HandleAsync(Admin, failed.Id, NoNote);

        Assert.Equal(("admin_notification_resent", $"notification={failed.Id} type=movieadded event={EventId}"), await JournaledAsync());
        Assert.Empty(await _inboxes.ListByUserIdAsync(reached, 10));
        var delivered = Assert.Single(await _inboxes.ListByUserIdAsync(missed, 10));
        Assert.Equal((UserNotificationType.MovieAdded, Now), (delivered.Type, delivered.CreatedAt));
        Assert.Null(await _outbox.GetAsync(failed.Id));
    }

    [Fact]
    public async Task Resend_LeavesItToThePassWhenTheInlineDeliveryFails()
    {
        await NightAsync();
        var failed = await FailedAsync([await MemberAsync("lea")], Now.AddDays(-2));
        var unreachableUsers = new Mock<IUserRepository>();
        unreachableUsers
            .Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("server selection"));
        var audience = TestAudienceNotifier.Over(
            new InMemoryParticipantRepository(),
            unreachableUsers.Object,
            _subscriptions.Object,
            Mock.Of<IPushNotificationSender>(),
            _inboxes,
            _outbox,
            _clock);

        await new ResendFailedNotificationHandler(_outbox, _events, Journal(), audience, _clock).HandleAsync(Admin, failed.Id, NoNote);

        var requeued = await _outbox.GetAsync(failed.Id);
        Assert.NotNull(requeued);
        Assert.Equal(
            (false, 0, Now + EventAudienceNotifier.InlineDeliveryLease),
            (requeued.HasFailed, requeued.Attempts, requeued.AvailableAt));
    }

    [Fact]
    public async Task Resend_ANotificationForAGoneNight_DropsIt_AndJournalsTheDismissal()
    {
        var failed = await FailedAsync(["u1"], Now);

        var refused = await Assert.ThrowsAsync<ConflictException>(
            () => Resend().HandleAsync(Admin, failed.Id, new AdminNotificationDecisionRequest { Note = "deuxième essai" }));

        Assert.Equal(ErrorCodes.NotificationEventGone, refused.Reason);
        Assert.Null(await _outbox.GetAsync(failed.Id));
        Assert.Equal(
            ("admin_notification_dismissed", $"notification={failed.Id} type=movieadded event={EventId} cause=event_gone note=deuxième essai"),
            await JournaledAsync());
    }

    [Fact]
    public async Task Resend_ANotificationForAGoneNight_DropsItInTheJournalTransaction()
    {
        var failed = await FailedAsync(["u1"], Now);
        var droppedInTransaction = new List<bool>();
        var outbox = new Mock<INotificationOutboxRepository>();
        outbox.Setup(o => o.GetAsync(failed.Id, It.IsAny<CancellationToken>())).ReturnsAsync(failed);
        outbox.Setup(o => o.DeleteFailedAsync(failed.Id, It.IsAny<CancellationToken>()))
            .Callback(() => droppedInTransaction.Add(_unitOfWork.IsExecuting))
            .ReturnsAsync(true);

        await Assert.ThrowsAsync<ConflictException>(
            () => new ResendFailedNotificationHandler(outbox.Object, _events, Journal(), _audience, _clock).HandleAsync(Admin, failed.Id, NoNote));

        Assert.Equal([true], droppedInTransaction);
        Assert.Equal("admin_notification_dismissed", (await JournaledAsync()).Action);
    }

    [Fact]
    public async Task Resend_ANotificationAboutANightThatHasStarted_IsRefused_AndKeepsIt()
    {
        await _events.AddAsync(new EventEntityBuilder()
            .WithId(EventId)
            .WithSlug("soiree-horreur")
            .WithSchedule("2026-12-21", "20:30")
            .Build());
        var failed = await FailedAsync([await MemberAsync("lea")], Now.AddDays(-1));

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Resend().HandleAsync(Admin, failed.Id, NoNote));

        Assert.Equal(ErrorCodes.NotificationEventPast, refused.Reason);
        Assert.True((await _outbox.GetAsync(failed.Id))?.HasFailed);
        Assert.Empty(await _audit.ListOldestFirstAsync());
    }

    [Fact]
    public async Task Resend_AGroupPoll_NeedsNoNight()
    {
        var lea = await MemberAsync("lea");
        var failed = await FailedAsync(
            [lea],
            Now,
            new UserNotification { Type = UserNotificationType.GroupPoll, GroupName = "Ciné du jeudi" },
            eventId: "65f0c0ffee0000000000d001");

        await Resend().HandleAsync(Admin, failed.Id, NoNote);

        Assert.Equal("admin_notification_resent", (await JournaledAsync()).Action);
        Assert.Null(await _outbox.GetAsync(failed.Id));
    }

    [Fact]
    public async Task Resend_TheAnnouncementOfADeletedNight_NeedsNoNight()
    {
        var lea = await MemberAsync("lea");
        var failed = await FailedAsync(
            [lea],
            Now,
            new UserNotification { Type = UserNotificationType.EventDeleted, EventTitle = "Soirée annulée" });

        await Resend().HandleAsync(Admin, failed.Id, NoNote);

        Assert.Single(await _inboxes.ListByUserIdAsync(lea, 10));
    }

    [Fact]
    public async Task Resend_AnUnknownNotification_IsNotFound()
    {
        var refused = await Assert.ThrowsAsync<NotFoundException>(() => Resend().HandleAsync(Admin, "65f0c0ffee0000000000f404", NoNote));

        Assert.Equal(ErrorCodes.FailedNotificationNotFound, refused.Reason);
    }

    [Fact]
    public async Task Resend_ANotificationStillOnItsWay_IsAConflict()
    {
        await NightAsync();
        var pending = await _audience.QueueForUsersAsync(["u1"], new EventAudienceMessage(
            EventId,
            new UserNotification { Type = UserNotificationType.MovieAdded, EventId = EventId },
            new PushMessage("Nouveau film", "Alien")));

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Resend().HandleAsync(Admin, pending!.Id, NoNote));

        Assert.Equal(ErrorCodes.NotificationNotFailed, refused.Reason);
        Assert.Empty(await _audit.ListOldestFirstAsync());
    }

    [Fact]
    public async Task Dismiss_DropsTheFailedNotification_AndJournalsIt()
    {
        var failed = await FailedAsync(["u1"], Now);

        await Dismiss().HandleAsync(Admin, failed.Id, NoNote);

        Assert.Null(await _outbox.GetAsync(failed.Id));
        Assert.Equal(("admin_notification_dismissed", $"notification={failed.Id} type=movieadded event={EventId}"), await JournaledAsync());
    }

    [Fact]
    public async Task Dismiss_ANotificationStillOnItsWay_IsAConflict_AndKeepsIt()
    {
        var pending = await _audience.QueueForUsersAsync(["u1"], new EventAudienceMessage(
            EventId,
            new UserNotification { Type = UserNotificationType.MovieAdded, EventId = EventId },
            new PushMessage("Nouveau film", "Alien")));

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Dismiss().HandleAsync(Admin, pending!.Id, NoNote));

        Assert.Equal(ErrorCodes.NotificationNotFailed, refused.Reason);
        Assert.NotNull(await _outbox.GetAsync(pending!.Id));
        Assert.Empty(await _audit.ListOldestFirstAsync());
    }

    [Fact]
    public async Task Dismiss_AnUnknownNotification_IsNotFound()
    {
        var refused = await Assert.ThrowsAsync<NotFoundException>(() => Dismiss().HandleAsync(Admin, "65f0c0ffee0000000000f404", NoNote));

        Assert.Equal(ErrorCodes.FailedNotificationNotFound, refused.Reason);
    }
}
