using MoviePicker.Api.Application.Avatars;
using MoviePicker.Api.Application.Banners;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IRemoveReportedPhotoHandler
{
    Task HandleAsync(string adminUserId, string reportId, AdminRemovePhotoRequest request, CancellationToken ct = default);
}

public sealed class RemoveReportedPhotoHandler : IRemoveReportedPhotoHandler
{
    private readonly IPhotoReportRepository _reports;
    private readonly IAdminAuditJournal _journal;
    private readonly AvatarPhotoWriter _avatars;
    private readonly ProfileBannerWriter _banners;
    private readonly ModerationNotices _notices;
    private readonly TimeProvider _clock;

    public RemoveReportedPhotoHandler(
        IPhotoReportRepository reports,
        IAdminAuditJournal journal,
        AvatarPhotoWriter avatars,
        ProfileBannerWriter banners,
        ModerationNotices notices,
        TimeProvider clock)
    {
        _reports = reports;
        _journal = journal;
        _avatars = avatars;
        _banners = banners;
        _notices = notices;
        _clock = clock;
    }

    public async Task HandleAsync(string adminUserId, string reportId, AdminRemovePhotoRequest request, CancellationToken ct = default)
    {
        var rule = ModerationRules.ParsePhotoRule(request.Rule) ?? throw Errors.UnknownModerationRule();
        var report = await OpenReportAsync(_reports, reportId, ct);
        var decided = report.Decided(PhotoReportStatus.Removed, rule, _clock.GetUtcNow());
        User? owner = null;
        await _journal.RecordAsync(
            new AdminAuditRecord(
                adminUserId,
                AdminAction.AdminPhotoRemoved,
                report.OwnerUserId,
                ModerationAuditReason.OfPhoto(report, rule, request.Note)),
            async token =>
            {
                owner = await TakeDownAsync(report, token);
                if (!await _reports.SaveDecisionAsync(decided, token))
                    throw Errors.PhotoReportDecided();
            },
            ct);

        await _notices.TellOwnerPhotoRemovedAsync(owner!, report.Kind, rule, decided.DecidedAt!.Value);
        await _notices.TellReportersAsync(decided, report.ReportersToTell(), owner!.Handle);
    }

    internal static async Task<PhotoReport> OpenReportAsync(IPhotoReportRepository reports, string reportId, CancellationToken ct)
    {
        var report = await reports.GetAsync(reportId, ct) ?? throw Errors.PhotoReportNotFound();
        return report.Status == PhotoReportStatus.Open ? report : throw Errors.PhotoReportDecided();
    }

    private Task<User> TakeDownAsync(PhotoReport report, CancellationToken ct) =>
        report.Kind == ReportedPhotoKind.Banner
            ? _banners.DeleteReportedPhotoAsync(report.OwnerUserId, report.PhotoKey, ct)
            : _avatars.RemoveReportedAsync(report.OwnerUserId, report.PhotoKey, ct);
}
