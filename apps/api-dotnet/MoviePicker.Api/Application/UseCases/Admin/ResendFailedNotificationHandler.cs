using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IResendFailedNotificationHandler
{
    Task HandleAsync(string adminUserId, string notificationId, AdminNotificationDecisionRequest request, CancellationToken ct = default);
}

public sealed class ResendFailedNotificationHandler : IResendFailedNotificationHandler
{
    private readonly INotificationOutboxRepository _outbox;
    private readonly IEventRepository _events;
    private readonly IAdminAuditJournal _journal;
    private readonly EventAudienceNotifier _audience;
    private readonly TimeProvider _clock;

    public ResendFailedNotificationHandler(
        INotificationOutboxRepository outbox,
        IEventRepository events,
        IAdminAuditJournal journal,
        EventAudienceNotifier audience,
        TimeProvider clock)
    {
        _outbox = outbox;
        _events = events;
        _journal = journal;
        _audience = audience;
        _clock = clock;
    }

    public async Task HandleAsync(string adminUserId, string notificationId, AdminNotificationDecisionRequest request, CancellationToken ct = default)
    {
        var failed = await ListFailedNotificationsHandler.FailedAsync(_outbox, notificationId, ct);
        if (failed.Inbox.EventId is { } nightId && (await _events.ListByIdsAsync([nightId], ct)).Count == 0)
        {
            await _outbox.DeleteFailedAsync(failed.Id, ct);
            throw Errors.NotificationEventGone();
        }

        var now = _clock.GetUtcNow();
        QueuedNotification? requeued = null;
        await _journal.RecordAsync(
            new AdminAuditRecord(adminUserId, AdminAction.AdminNotificationResent, Reason: ModerationAuditReason.OfNotification(failed, request.Note)),
            async token =>
            {
                await ListFailedNotificationsHandler.FailedAsync(_outbox, notificationId, token);
                requeued = await _outbox.RequeueFailedAsync(notificationId, now, now + EventAudienceNotifier.InlineDeliveryLease, token)
                    ?? throw Errors.NotificationNotFailed();
            },
            ct);

        await _audience.SendAsync(requeued);
    }
}
