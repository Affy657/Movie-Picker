using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IDismissFailedNotificationHandler
{
    Task HandleAsync(string adminUserId, string notificationId, AdminNotificationDecisionRequest request, CancellationToken ct = default);
}

public sealed class DismissFailedNotificationHandler : IDismissFailedNotificationHandler
{
    private readonly INotificationOutboxRepository _outbox;
    private readonly IAdminAuditJournal _journal;

    public DismissFailedNotificationHandler(INotificationOutboxRepository outbox, IAdminAuditJournal journal)
    {
        _outbox = outbox;
        _journal = journal;
    }

    public async Task HandleAsync(string adminUserId, string notificationId, AdminNotificationDecisionRequest request, CancellationToken ct = default)
    {
        var failed = await ListFailedNotificationsHandler.FailedAsync(_outbox, notificationId, ct);
        await _journal.RecordAsync(
            new AdminAuditRecord(adminUserId, AdminAction.AdminNotificationDismissed, Reason: ModerationAuditReason.OfNotification(failed, request.Note)),
            async token =>
            {
                await ListFailedNotificationsHandler.FailedAsync(_outbox, notificationId, token);
                if (!await _outbox.DeleteFailedAsync(notificationId, token))
                    throw Errors.NotificationNotFailed();
            },
            ct);
    }
}
