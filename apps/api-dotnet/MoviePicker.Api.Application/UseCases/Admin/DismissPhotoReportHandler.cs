using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IDismissPhotoReportHandler
{
    Task HandleAsync(string adminUserId, string reportId, AdminDismissPhotoReportRequest request, CancellationToken ct = default);
}

public sealed class DismissPhotoReportHandler : IDismissPhotoReportHandler
{
    private readonly IPhotoReportRepository _reports;
    private readonly IUserRepository _users;
    private readonly IAdminAuditJournal _journal;
    private readonly ModerationNotices _notices;
    private readonly TimeProvider _clock;

    public DismissPhotoReportHandler(
        IPhotoReportRepository reports,
        IUserRepository users,
        IAdminAuditJournal journal,
        ModerationNotices notices,
        TimeProvider clock)
    {
        _reports = reports;
        _users = users;
        _journal = journal;
        _notices = notices;
        _clock = clock;
    }

    public async Task HandleAsync(string adminUserId, string reportId, AdminDismissPhotoReportRequest request, CancellationToken ct = default)
    {
        var report = await RemoveReportedPhotoHandler.OpenReportAsync(_reports, reportId, ct);
        var now = _clock.GetUtcNow();
        PhotoReportDecision? decision = null;
        await _journal.RecordAsync(
            new AdminAuditRecord(
                adminUserId,
                AdminAction.AdminPhotoDismissed,
                report.OwnerUserId,
                ModerationAuditReason.OfPhoto(report, rule: null, request.Note)),
            async token =>
            {
                var current = await RemoveReportedPhotoHandler.OpenReportAsync(_reports, reportId, token);
                decision = await RemoveReportedPhotoHandler.DecideAsync(_reports, current, PhotoReportStatus.Dismissed, rule: null, now, token);
            },
            ct);

        var owner = await _users.GetByIdAsync(report.OwnerUserId, CancellationToken.None);
        await _notices.TellReportersAsync(decision!.Decided, decision.ReportersToTell, owner?.Handle ?? string.Empty);
    }
}
