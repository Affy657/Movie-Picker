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
        await DropAsync(_journal, _outbox, adminUserId, failed, ModerationAuditReason.OfNotification(failed, request.Note), ct);
    }

    internal static Task DropAsync(
        IAdminAuditJournal journal,
        INotificationOutboxRepository outbox,
        string adminUserId,
        QueuedNotification failed,
        string? reason,
        CancellationToken ct) =>
        journal.RecordAsync(
            new AdminAuditRecord(adminUserId, AdminAction.AdminNotificationDismissed, Reason: reason),
            async token =>
            {
                await ListFailedNotificationsHandler.FailedAsync(outbox, failed.Id, token);
                if (!await outbox.DeleteFailedAsync(failed.Id, token))
                    throw Errors.NotificationNotFailed();
            },
            ct);
}
