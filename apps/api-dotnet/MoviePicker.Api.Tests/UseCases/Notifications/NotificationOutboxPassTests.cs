using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Notifications;

public sealed class NotificationOutboxPassTests
{
    private const UserNotificationType Type = UserNotificationType.MovieAdded;

    private static readonly DateTimeOffset QueuedAt = new(2026, 12, 21, 19, 30, 0, TimeSpan.Zero);

    private static readonly EventAudienceMessage Message = new(
        "evt1",
        new UserNotification { Type = Type, EventId = "evt1", EventTitle = "Soirée" },
        new PushMessage("Titre", "Corps"));

    private readonly MovableClock _clock = new(QueuedAt);
    private readonly InMemoryNotificationOutboxRepository _outbox = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<IUserNotificationRepository> _notifications = new();
    private readonly Mock<IPushSubscriptionRepository> _subscriptions = new();
    private readonly Mock<IAdminAlerts> _alerts = new();
    private readonly EventAudienceNotifier _audience;
    private readonly NotificationOutboxPass _sut;

    public NotificationOutboxPassTests()
    {
        _users.Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<string> ids, CancellationToken _) => ids
                .Select(id => new User { Id = id, NotificationPreferences = new Dictionary<UserNotificationType, bool> { [Type] = true } })
                .ToList());
        _subscriptions
            .Setup(r => r.ListByUserIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _audience = TestAudienceNotifier.Over(
            new InMemoryParticipantRepository(),
            _users.Object,
            _subscriptions.Object,
            Mock.Of<IPushNotificationSender>(),
            _notifications.Object,
            _outbox,
            _clock);
        _sut = new NotificationOutboxPass(_outbox, _audience, _alerts.Object, NullLogger<NotificationOutboxPass>.Instance, _clock);
    }

    private Task<QueuedNotification?> QueueAsync(params string[] recipients) => _audience.QueueForUsersAsync(recipients, Message);

    private void VerifyInbox(string userId, Times times) =>
        _notifications.Verify(
            n => n.AddAsync(It.Is<UserNotification>(u => u.UserId == userId), It.IsAny<CancellationToken>()),
            times);

    private void InboxFails() =>
        _notifications.Setup(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("mongo down"));

    [Fact]
    public async Task RunAsync_EmptyOutbox_DoesNothing()
    {
        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 0, 0), result);
    }

    [Fact]
    public async Task RunAsync_LeavesAnEntryWhoseInlineDeliveryMayStillBeRunning()
    {
        await QueueAsync("u1");
        _clock.Advance(EventAudienceNotifier.InlineDeliveryLease - TimeSpan.FromSeconds(1));

        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 0, 0), result);
        Assert.Single(_outbox.Pending());
        VerifyInbox("u1", Times.Never());
    }

    [Fact]
    public async Task RunAsync_DeliversWhatTheInlineDeliveryLeftBehind_AndEmptiesTheOutbox()
    {
        await QueueAsync("u1", "u2");
        _clock.Advance(TimeSpan.FromMinutes(3));

        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(1, 0, 0), result);
        VerifyInbox("u1", Times.Once());
        VerifyInbox("u2", Times.Once());
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task RunAsync_KeepsTheTimeTheNotificationWasQueuedAt()
    {
        await QueueAsync("u1");
        _clock.Advance(TimeSpan.FromMinutes(5));

        await _sut.RunAsync();

        _notifications.Verify(
            n => n.AddAsync(It.Is<UserNotification>(u => u.CreatedAt == QueuedAt), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task RunAsync_FailedDelivery_IsPostponedWithABackoff()
    {
        await QueueAsync("u1");
        InboxFails();
        _clock.Advance(TimeSpan.FromMinutes(3));

        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 1, 0), result);
        var pending = Assert.Single(_outbox.Pending());
        Assert.Equal(1, pending.Attempts);
        Assert.Equal(_clock.GetUtcNow() + NotificationOutboxPass.RetryDelayAfter(1), pending.AvailableAt);
    }

    [Fact]
    public async Task RunAsync_RetriesAPostponedEntryOnlyOnceItsDelayHasPassed()
    {
        await QueueAsync("u1");
        InboxFails();
        _clock.Advance(TimeSpan.FromMinutes(3));
        await _sut.RunAsync();
        _notifications.Reset();

        _clock.Advance(NotificationOutboxPass.RetryDelayAfter(1) - TimeSpan.FromSeconds(1));
        var early = await _sut.RunAsync();
        _clock.Advance(TimeSpan.FromSeconds(1));
        var due = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 0, 0), early);
        Assert.Equal(new NotificationOutboxPassResult(1, 0, 0), due);
        VerifyInbox("u1", Times.Once());
        Assert.Empty(_outbox.Pending());
    }

    [Fact]
    public async Task RunAsync_FailedDelivery_RemembersWhyItFailed()
    {
        await QueueAsync("u1");
        _notifications.Setup(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("server selection"));
        _clock.Advance(TimeSpan.FromMinutes(3));

        await _sut.RunAsync();

        Assert.Equal(NotificationFailures.Timeout, Assert.Single(_outbox.Pending()).LastError);
    }

    [Fact]
    public async Task RunAsync_GivesUpAfterTheLastAttempt_AndKeepsTheEntryAsFailed()
    {
        var queued = await QueueAsync("u1");
        await _outbox.PostponeAsync(queued!.Id, QueuedAt, NotificationFailures.Timeout);
        for (var attempt = 0; attempt < NotificationOutboxPass.MaxAttempts; attempt++)
            await _outbox.ClaimNextDueAsync(QueuedAt, TimeSpan.Zero);

        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 0, 1), result);
        var failed = Assert.Single(_outbox.Pending());
        Assert.Equal(
            ((DateTimeOffset?)QueuedAt, NotificationOutboxPass.MaxAttempts, NotificationFailures.Timeout),
            (failed.FailedAt, failed.Attempts, failed.LastError));
        VerifyInbox("u1", Times.Never());
    }

    [Fact]
    public async Task RunAsync_GivesUpOnANotificationOlderThanADay()
    {
        await QueueAsync("u1");
        _clock.Advance(NotificationOutboxPass.MaxAge + TimeSpan.FromMinutes(1));

        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 0, 1), result);
        var failed = Assert.Single(_outbox.Pending());
        Assert.Equal(((DateTimeOffset?)_clock.GetUtcNow(), 0), (failed.FailedAt, failed.Attempts));
        VerifyInbox("u1", Times.Never());
        _alerts.Verify(a => a.NotificationAbandonedAsync(failed.Id, "Soirée", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RunAsync_ADeliveryThatWillBeRetried_AlertsNobody()
    {
        await QueueAsync("u1");
        InboxFails();
        _clock.Advance(TimeSpan.FromMinutes(3));

        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 1, 0), result);
        _alerts.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task RunAsync_NeverTakesAFailedEntryAgain()
    {
        await QueueAsync("u1");
        _clock.Advance(NotificationOutboxPass.MaxAge + TimeSpan.FromMinutes(1));
        await _sut.RunAsync();

        _clock.Advance(TimeSpan.FromDays(2));
        var result = await _sut.RunAsync();

        Assert.Equal(new NotificationOutboxPassResult(0, 0, 0), result);
        VerifyInbox("u1", Times.Never());
    }

    [Fact]
    public async Task RunAsync_TakesAtMostOneHundredEntries()
    {
        for (var i = 0; i <= NotificationOutboxPass.MaxEntriesPerPass; i++)
            await QueueAsync($"u{i}");
        _clock.Advance(TimeSpan.FromMinutes(3));

        var result = await _sut.RunAsync();

        Assert.Equal(NotificationOutboxPass.MaxEntriesPerPass, result.Delivered);
        Assert.Single(_outbox.Pending());
    }

    [Theory]
    [InlineData(1, 1)]
    [InlineData(2, 2)]
    [InlineData(3, 4)]
    [InlineData(6, 32)]
    [InlineData(40, 64)]
    public void RetryDelayAfter_DoublesWithEachAttempt_CappedAtSixtyFourMinutes(int attempts, int minutes)
    {
        Assert.Equal(TimeSpan.FromMinutes(minutes), NotificationOutboxPass.RetryDelayAfter(attempts));
    }
}
