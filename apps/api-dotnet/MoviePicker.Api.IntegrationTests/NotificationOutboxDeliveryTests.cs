using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class NotificationOutboxDeliveryTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const UserNotificationType Type = UserNotificationType.MoviePicked;

    private readonly MoviePickerApplicationFactory _factory;

    public NotificationOutboxDeliveryTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private static EventAudienceMessage MessageFor(string eventId) => new(
        eventId,
        new UserNotification { Type = Type, EventId = eventId, EventTitle = "Soirée de l'outbox" },
        new PushMessage("Titre", "Corps"));

    private static string NewEventId() => MongoDB.Bson.ObjectId.GenerateNewId().ToString();

    private async Task<string> UserAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var suffix = Guid.NewGuid().ToString("N")[..8];
        var now = DateTimeOffset.UtcNow;
        var user = await scope.ServiceProvider.GetRequiredService<IUserRepository>().AddAsync(new User
        {
            Id = string.Empty,
            Email = $"outbox-{suffix}@example.test",
            DisplayName = "Outbox",
            Handle = "outbox" + suffix,
            CreatedAt = now,
            UpdatedAt = now
        });
        return user.Id;
    }

    private async Task<int> InboxCountAsync(string userId, string eventId)
    {
        using var scope = _factory.Services.CreateScope();
        var inbox = await scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>().ListByUserIdAsync(userId);
        return inbox.Count(notification => notification.Type == Type && notification.EventId == eventId);
    }

    private async Task<QueuedNotification> QueueAsync(string eventId, params string[] recipients)
    {
        using var scope = _factory.Services.CreateScope();
        var queued = await scope.ServiceProvider.GetRequiredService<EventAudienceNotifier>()
            .QueueForUsersAsync(recipients, MessageFor(eventId));
        return queued!;
    }

    private async Task<QueuedNotification?> PendingAsync(string id)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<INotificationOutboxRepository>().GetAsync(id);
    }

    [Fact]
    public async Task ANotificationQueuedInATransactionThatFails_IsNeverSent()
    {
        var recipient = await UserAsync();
        var eventId = NewEventId();
        string? queuedId = null;
        using (var scope = _factory.Services.CreateScope())
        {
            var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
            var audience = scope.ServiceProvider.GetRequiredService<EventAudienceNotifier>();

            await Assert.ThrowsAsync<InvalidOperationException>(() => unitOfWork.ExecuteAsync(async token =>
            {
                queuedId = (await audience.QueueForUsersAsync([recipient], MessageFor(eventId), token))!.Id;
                throw new InvalidOperationException("the business write failed after the notification was queued");
            }));
        }

        Assert.NotNull(queuedId);
        Assert.Null(await PendingAsync(queuedId));
        Assert.Equal(0, await InboxCountAsync(recipient, eventId));
    }

    [Fact]
    public async Task ANotificationQueuedInATransactionThatCommits_IsDeliveredAndLeavesTheOutbox()
    {
        var recipient = await UserAsync();
        var eventId = NewEventId();
        QueuedNotification? queued = null;
        using (var scope = _factory.Services.CreateScope())
        {
            var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
            var audience = scope.ServiceProvider.GetRequiredService<EventAudienceNotifier>();
            await unitOfWork.ExecuteAsync(async token =>
                queued = await audience.QueueForUsersAsync([recipient], MessageFor(eventId), token));
            await audience.SendAsync(queued);
        }

        Assert.Equal(1, await InboxCountAsync(recipient, eventId));
        Assert.Null(await PendingAsync(queued!.Id));
    }

    [Fact]
    public async Task TwoDeliveriesOfTheSameEntryAtOnce_GiveEachRecipientASingleNotification()
    {
        var first = await UserAsync();
        var second = await UserAsync();
        var eventId = NewEventId();
        var queued = await QueueAsync(eventId, first, second);

        await Task.WhenAll(Enumerable.Range(0, 4).Select(async _ =>
        {
            using var scope = _factory.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<EventAudienceNotifier>().DeliverAsync(queued, CancellationToken.None);
        }));

        Assert.Equal(1, await InboxCountAsync(first, eventId));
        Assert.Equal(1, await InboxCountAsync(second, eventId));
        Assert.Null(await PendingAsync(queued.Id));
    }

    [Fact]
    public async Task AnEntryTheInlineDeliveryLeftBehind_IsDeliveredByThePass_ToWhoeverItHadNotReached()
    {
        var reached = await UserAsync();
        var missed = await UserAsync();
        var eventId = NewEventId();
        var queued = await QueueAsync(eventId, reached, missed);
        using (var scope = _factory.Services.CreateScope())
        {
            var outbox = scope.ServiceProvider.GetRequiredService<INotificationOutboxRepository>();
            var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
            await notifications.AddAsync(queued.Inbox with { UserId = reached, CreatedAt = queued.CreatedAt });
            await outbox.MarkDeliveredAsync(queued.Id, [reached]);
            await outbox.PostponeAsync(queued.Id, DateTimeOffset.UtcNow.AddMinutes(-1));
        }

        using (var scope = _factory.Services.CreateScope())
        {
            var result = await scope.ServiceProvider.GetRequiredService<INotificationOutboxPass>().RunAsync();
            Assert.True(result.Delivered >= 1);
        }

        Assert.Equal(1, await InboxCountAsync(reached, eventId));
        Assert.Equal(1, await InboxCountAsync(missed, eventId));
        Assert.Null(await PendingAsync(queued.Id));
    }
}
