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
    public const string EventGoneCause = "event_gone";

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
        var now = _clock.GetUtcNow();
        if (failed.Inbox.EventId is { } nightId)
            await RefuseWhenTheNightIsNoLongerAheadAsync(adminUserId, failed, nightId, request.Note, now, ct);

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

    private async Task RefuseWhenTheNightIsNoLongerAheadAsync(
        string adminUserId,
        QueuedNotification failed,
        string nightId,
        string? note,
        DateTimeOffset now,
        CancellationToken ct)
    {
        var found = await _events.ListByIdsAsync([nightId], ct);
        if (found.Count == 0)
        {
            await DismissFailedNotificationHandler.DropAsync(
                _journal,
                _outbox,
                adminUserId,
                failed,
                ModerationAuditReason.OfNotification(failed, note, EventGoneCause),
                ct);
            throw Errors.NotificationEventGone();
        }
        if (found[0].HasStarted(now))
            throw Errors.NotificationEventPast();
    }
}
