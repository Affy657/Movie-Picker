using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public sealed record EventAudienceMessage(string EventId, UserNotification Inbox, PushMessage Push);

public sealed class EventAudienceNotifier
{
    public static readonly TimeSpan InlineDeliveryLease = TimeSpan.FromMinutes(2);

    private readonly INotificationOutboxRepository _outbox;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IParticipantRepository _participants;
    private readonly IUserRepository _users;
    private readonly IPushSubscriptionRepository _subscriptions;
    private readonly IPushNotificationSender _sender;
    private readonly IUserNotificationRepository _notifications;
    private readonly ILogger<EventAudienceNotifier> _logger;
    private readonly TimeProvider _clock;

    public EventAudienceNotifier(
        INotificationOutboxRepository outbox,
        IUnitOfWork unitOfWork,
        IParticipantRepository participants,
        IUserRepository users,
        IPushSubscriptionRepository subscriptions,
        IPushNotificationSender sender,
        IUserNotificationRepository notifications,
        ILogger<EventAudienceNotifier> logger,
        TimeProvider clock)
    {
        _outbox = outbox;
        _unitOfWork = unitOfWork;
        _participants = participants;
        _users = users;
        _subscriptions = subscriptions;
        _sender = sender;
        _notifications = notifications;
        _logger = logger;
        _clock = clock;
    }

    public Task<QueuedNotification> QueueForParticipantsAsync(
        EventAudienceMessage message,
        string? exceptUserId,
        CancellationToken ct = default) =>
        QueueAsync(message, recipientUserIds: null, exceptUserId, ct);

    public async Task<QueuedNotification?> QueueForUsersAsync(
        IReadOnlyCollection<string> userIds,
        EventAudienceMessage message,
        CancellationToken ct = default)
    {
        var recipients = userIds.Where(userId => !string.IsNullOrEmpty(userId)).Distinct(StringComparer.Ordinal).ToList();
        if (recipients.Count == 0)
            return null;
        return await QueueAsync(message, recipients, exceptUserId: null, ct);
    }

    public async Task SendAsync(QueuedNotification? queued)
    {
        if (queued is null)
            return;

        try
        {
            await DeliverAsync(queued, CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(
                ex,
                "{Type} notification for movie night {EventId} stays in the outbox until the next pass",
                queued.Inbox.Type,
                queued.EventId);
            await RecordWhyItWaitsAsync(queued, ex);
        }
    }

    public async Task SendAsync(IEnumerable<QueuedNotification?> queued)
    {
        foreach (var notification in queued)
            await SendAsync(notification);
    }

    public async Task DeliverAsync(QueuedNotification queued, CancellationToken ct)
    {
        var notifiable = await NotifiableRecipientsAsync(queued, ct);
        var reached = notifiable.Count == 0 ? [] : await AddToInboxesOnceAsync(queued, notifiable, ct);
        await PushAsync(reached, queued, ct);
        await _outbox.DeleteAsync(queued.Id, ct);
    }

    private Task<QueuedNotification> QueueAsync(
        EventAudienceMessage message,
        IReadOnlyList<string>? recipientUserIds,
        string? exceptUserId,
        CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        return _outbox.AddAsync(
            new QueuedNotification
            {
                EventId = message.EventId,
                RecipientUserIds = recipientUserIds,
                ExceptUserId = exceptUserId,
                Inbox = message.Inbox,
                Push = message.Push,
                CreatedAt = now,
                AvailableAt = now + InlineDeliveryLease
            },
            ct);
    }

    private async Task RecordWhyItWaitsAsync(QueuedNotification queued, Exception failure)
    {
        try
        {
            await _outbox.RecordLastErrorAsync(queued.Id, NotificationFailures.CodeOf(failure), CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "{Type} notification for movie night {EventId} waits without its cause", queued.Inbox.Type, queued.EventId);
        }
    }

    private async Task<IReadOnlyList<string>> NotifiableRecipientsAsync(QueuedNotification queued, CancellationToken ct)
    {
        var recipients = await RecipientsAsync(queued, ct);
        if (recipients.Count == 0)
            return [];

        var users = await _users.ListByIdsAsync(recipients, ct);
        return users.Where(user => user.NotifiesOn(queued.Inbox.Type)).Select(user => user.Id).ToList();
    }

    private async Task<IReadOnlyList<string>> RecipientsAsync(QueuedNotification queued, CancellationToken ct)
    {
        if (queued.RecipientUserIds is { } explicitRecipients)
            return explicitRecipients;

        var participants = await _participants.ListByEventIdAsync(queued.EventId, ct);
        return participants
            .Where(p => !string.IsNullOrEmpty(p.UserId) && p.UserId != queued.ExceptUserId)
            .Select(p => p.UserId!)
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }

    private async Task<IReadOnlyList<string>> AddToInboxesOnceAsync(
        QueuedNotification queued,
        IReadOnlyList<string> notifiable,
        CancellationToken ct)
    {
        IReadOnlyList<string> reached = [];
        await _unitOfWork.ExecuteAsync(
            async token =>
            {
                var current = await _outbox.GetAsync(queued.Id, token);
                if (current is null)
                {
                    reached = [];
                    return;
                }

                var delivered = current.DeliveredUserIds.ToHashSet(StringComparer.Ordinal);
                var pending = notifiable.Where(userId => !delivered.Contains(userId)).ToList();
                foreach (var userId in pending)
                    await _notifications.AddAsync(queued.Inbox with { UserId = userId, CreatedAt = queued.CreatedAt }, token);
                await _outbox.MarkDeliveredAsync(queued.Id, pending, token);
                reached = pending;
            },
            ct);
        return reached;
    }

    private async Task PushAsync(IReadOnlyList<string> userIds, QueuedNotification queued, CancellationToken ct)
    {
        if (userIds.Count == 0)
            return;

        try
        {
            var recipients = userIds.ToHashSet(StringComparer.Ordinal);
            var subscriptions = await _subscriptions.ListByUserIdsAsync(recipients, ct);
            if (subscriptions.Count > 0)
                await PushFanOut.SendToAllAsync(_sender, subscriptions.Where(s => recipients.Contains(s.UserId)), queued.Push, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "{Type} push failed for movie night {EventId}, the inboxes already went out", queued.Inbox.Type, queued.EventId);
        }
    }
}
