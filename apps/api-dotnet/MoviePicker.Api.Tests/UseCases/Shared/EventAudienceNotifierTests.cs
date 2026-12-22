using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Shared;

public sealed class EventAudienceNotifierTests
{
    private const UserNotificationType Type = UserNotificationType.MovieAdded;

    private static readonly Dictionary<UserNotificationType, bool> OptedIn = new() { [Type] = true };
    private static readonly Dictionary<UserNotificationType, bool> OptedOut = new() { [Type] = false };
    private static readonly DateTimeOffset QueuedAt = new(2026, 12, 21, 19, 30, 0, TimeSpan.Zero);

    private readonly Mock<IParticipantRepository> _participants = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<IPushSubscriptionRepository> _subscriptions = new();
    private readonly Mock<IPushNotificationSender> _sender = new();
    private readonly Mock<IUserNotificationRepository> _notifications = new();
    private readonly InMemoryNotificationOutboxRepository _outbox = new();
    private readonly EventAudienceNotifier _sut;

    private static readonly EventAudienceMessage Message = new(
        "evt1",
        new UserNotification { Type = Type, EventId = "evt1", EventTitle = "Soirée" },
        new PushMessage("Titre", "Corps"));

    public EventAudienceNotifierTests()
    {
        _subscriptions
            .Setup(r => r.ListByUserIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _sut = TestAudienceNotifier.Over(
            _participants.Object, _users.Object, _subscriptions.Object, _sender.Object, _notifications.Object,
            _outbox, new MovableClock(QueuedAt));
    }

    private void HasParticipants(params string?[] userIds) =>
        _participants.Setup(r => r.ListByEventIdAsync("evt1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(userIds.Select((u, i) => new Participant { Id = $"p{i}", EventId = "evt1", Pseudo = $"P{i}", UserId = u }).ToList());

    private void HasUsers(params User[] users) =>
        _users.Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(users.ToList());

    private void HasSubscriptions(params string[] userIds) =>
        _subscriptions
            .Setup(r => r.ListByUserIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(userIds
                .Select(userId => new PushSubscription { Id = $"s-{userId}", UserId = userId, Endpoint = $"https://push/{userId}", P256dh = "k", Auth = "a" })
                .ToList());

    private void VerifyInbox(string userId, Times times) =>
        _notifications.Verify(
            n => n.AddAsync(It.Is<UserNotification>(u => u.UserId == userId), It.IsAny<CancellationToken>()),
            times);

    private void VerifyPush(string userId, Times times) =>
        _sender.Verify(
            s => s.SendAsync(It.Is<PushSubscription>(p => p.UserId == userId), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()),
            times);

    [Fact]
    public async Task QueueForParticipantsAsync_WritesTheIntentAndDeliversNothingYet()
    {
        var queued = await _sut.QueueForParticipantsAsync(Message, exceptUserId: "actor");

        var pending = Assert.Single(_outbox.Pending());
        Assert.Equal(queued.Id, pending.Id);
        Assert.Equal("evt1", pending.EventId);
        Assert.True(pending.GoesToTheParticipants);
        Assert.Equal("actor", pending.ExceptUserId);
        Assert.Equal(QueuedAt, pending.CreatedAt);
        Assert.Equal(QueuedAt + EventAudienceNotifier.InlineDeliveryLease, pending.AvailableAt);
        Assert.Equal(Message.Push, pending.Push);
        _participants.Verify(r => r.ListByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
        _notifications.Verify(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task QueueForUsersAsync_KeepsEachRecipientOnceAndDropsTheEmptyOnes()
    {
        var queued = await _sut.QueueForUsersAsync(["u1", "", "u2", "u1"], Message);

        Assert.NotNull(queued);
        Assert.Equal(["u1", "u2"], Assert.Single(_outbox.Pending()).RecipientUserIds);
    }

    [Fact]
    public async Task QueueForUsersAsync_NoRecipient_QueuesNothing()
    {
        var queued = await _sut.QueueForUsersAsync([""], Message);

        Assert.Null(queued);
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task SendAsync_SkipsTheActorAndTheAnonymousAndDeduplicates()
    {
        HasParticipants("actor", null, "", "u1", "u1");
        IReadOnlyCollection<string>? asked = null;
        _users.Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .Callback((IReadOnlyCollection<string> ids, CancellationToken _) => asked = ids)
            .ReturnsAsync([new User { Id = "u1", NotificationPreferences = OptedIn }]);

        await _sut.SendAsync(await _sut.QueueForParticipantsAsync(Message, exceptUserId: "actor"));

        Assert.Equal(["u1"], asked);
        VerifyInbox("u1", Times.Once());
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task SendAsync_ReadsTheParticipantsAtDeliveryTime()
    {
        var queued = await _sut.QueueForParticipantsAsync(Message, exceptUserId: "actor");
        HasParticipants("actor", "joined-after-the-write");
        HasUsers(new User { Id = "joined-after-the-write", NotificationPreferences = OptedIn });

        await _sut.SendAsync(queued);

        VerifyInbox("joined-after-the-write", Times.Once());
    }

    [Fact]
    public async Task SendAsync_NoOneLeft_ReadsNoUserAndEmptiesTheOutbox()
    {
        HasParticipants("actor", null);

        await _sut.SendAsync(await _sut.QueueForParticipantsAsync(Message, exceptUserId: "actor"));

        _users.Verify(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()), Times.Never);
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task SendAsync_ToUsers_DoesNotReadTheParticipantsAndStampsEachEntryWithTheTimeOfTheWrite()
    {
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn }, new User { Id = "u2", NotificationPreferences = OptedIn });
        var added = new List<UserNotification>();
        _notifications.Setup(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()))
            .Callback((UserNotification n, CancellationToken _) => added.Add(n))
            .Returns(Task.CompletedTask);

        await _sut.SendAsync(await _sut.QueueForUsersAsync(["u1", "u2"], Message));

        _participants.Verify(r => r.ListByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
        Assert.Equal(["u1", "u2"], added.Select(n => n.UserId).Order());
        Assert.All(added, n =>
        {
            Assert.Equal(Type, n.Type);
            Assert.Equal("Soirée", n.EventTitle);
            Assert.False(n.IsRead);
            Assert.Equal(QueuedAt, n.CreatedAt);
        });
    }

    [Fact]
    public async Task SendAsync_ReachesOnlyTheUsersWhoWantThisNotification()
    {
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn }, new User { Id = "u2", NotificationPreferences = OptedOut });
        HasSubscriptions("u1", "u2");

        await _sut.SendAsync(await _sut.QueueForUsersAsync(["u1", "u2"], Message));

        _sender.Verify(s => s.SendAsync(It.Is<PushSubscription>(p => p.UserId == "u1"), Message.Push, It.IsAny<CancellationToken>()), Times.Once);
        VerifyPush("u2", Times.Never());
        VerifyInbox("u1", Times.Once());
        VerifyInbox("u2", Times.Never());
    }

    [Fact]
    public async Task SendAsync_InboxWriteFails_KeepsTheIntentForTheNextPassAndPushesNobody()
    {
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn }, new User { Id = "u2", NotificationPreferences = OptedIn });
        HasSubscriptions("u1", "u2");
        _notifications
            .Setup(n => n.AddAsync(It.Is<UserNotification>(u => u.UserId == "u2"), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("boom"));

        var queued = await _sut.QueueForUsersAsync(["u1", "u2"], Message);
        await _sut.SendAsync(queued);

        var pending = Assert.Single(_outbox.Pending());
        Assert.Equal(queued!.Id, pending.Id);
        Assert.Empty(pending.DeliveredUserIds);
        _sender.Verify(s => s.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task SendAsync_ParticipantLookupFails_NeverReachesTheCallerAndKeepsTheIntent()
    {
        _participants.Setup(r => r.ListByEventIdAsync("evt1", It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("boom"));

        await _sut.SendAsync(await _sut.QueueForParticipantsAsync(Message, exceptUserId: null));

        _notifications.Verify(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()), Times.Never);
        Assert.Single(_outbox.Pending());
    }

    [Fact]
    public async Task SendAsync_Fails_NamesWhyOnTheEntryLeftForThePass()
    {
        _participants.Setup(r => r.ListByEventIdAsync("evt1", It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("server selection"));

        await _sut.SendAsync(await _sut.QueueForParticipantsAsync(Message, exceptUserId: null));

        var pending = Assert.Single(_outbox.Pending());
        Assert.Equal(
            (NotificationFailures.Timeout, 0, QueuedAt + EventAudienceNotifier.InlineDeliveryLease),
            (pending.LastError, pending.Attempts, pending.AvailableAt));
    }

    [Fact]
    public async Task SendAsync_Fails_AndCannotNameWhy_StillNeverReachesTheCaller()
    {
        var outbox = new Mock<INotificationOutboxRepository>();
        outbox.Setup(o => o.GetAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ThrowsAsync(new TimeoutException("down"));
        outbox.Setup(o => o.RecordLastErrorAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("still down"));
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn });
        var sut = TestAudienceNotifier.Over(
            _participants.Object, _users.Object, _subscriptions.Object, _sender.Object, _notifications.Object, outbox.Object);

        await sut.SendAsync(new QueuedNotification
        {
            Id = "q1",
            EventId = "evt1",
            RecipientUserIds = ["u1"],
            Inbox = Message.Inbox,
            Push = Message.Push,
            CreatedAt = QueuedAt,
            AvailableAt = QueuedAt
        });

        outbox.Verify(o => o.RecordLastErrorAsync("q1", NotificationFailures.Timeout, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SendAsync_SubscriptionLookupFails_StillWritesTheInboxesAndEmptiesTheOutbox()
    {
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn });
        _subscriptions
            .Setup(r => r.ListByUserIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("boom"));

        await _sut.SendAsync(await _sut.QueueForUsersAsync(["u1"], Message));

        VerifyInbox("u1", Times.Once());
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task DeliverAsync_AgainAfterAPartialDelivery_ReachesOnlyTheRecipientsNotYetReached()
    {
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn }, new User { Id = "u2", NotificationPreferences = OptedIn });
        HasSubscriptions("u1", "u2");
        var queued = await _sut.QueueForUsersAsync(["u1", "u2"], Message);
        await _outbox.MarkDeliveredAsync(queued!.Id, ["u1"]);

        await _sut.DeliverAsync(queued, CancellationToken.None);

        VerifyInbox("u1", Times.Never());
        VerifyPush("u1", Times.Never());
        VerifyInbox("u2", Times.Once());
        VerifyPush("u2", Times.Once());
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task DeliverAsync_AlreadyDeliveredElsewhere_ReachesNobody()
    {
        HasUsers(new User { Id = "u1", NotificationPreferences = OptedIn });
        HasSubscriptions("u1");
        var queued = await _sut.QueueForUsersAsync(["u1"], Message);
        await _outbox.DeleteAsync(queued!.Id);

        await _sut.DeliverAsync(queued, CancellationToken.None);

        VerifyInbox("u1", Times.Never());
        VerifyPush("u1", Times.Never());
    }

    [Fact]
    public async Task SendAsync_NothingQueued_DoesNothing()
    {
        await _sut.SendAsync((QueuedNotification?)null);

        _users.VerifyNoOtherCalls();
        _participants.VerifyNoOtherCalls();
    }
}
