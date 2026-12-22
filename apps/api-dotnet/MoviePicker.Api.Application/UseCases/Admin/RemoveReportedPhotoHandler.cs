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
        var now = _clock.GetUtcNow();
        PhotoReportDecision? decision = null;
        User? owner = null;
        try
        {
            await _journal.RecordAsync(
                new AdminAuditRecord(
                    adminUserId,
                    AdminAction.AdminPhotoRemoved,
                    report.OwnerUserId,
                    ModerationAuditReason.OfPhoto(report, rule, request.Note)),
                async token =>
                {
                    var current = await OpenReportAsync(_reports, reportId, token);
                    owner = await TakeDownAsync(current, token);
                    decision = await DecideAsync(_reports, current, PhotoReportStatus.Removed, rule, now, token);
                },
                ct);
        }
        catch (ConflictException conflict) when (conflict.Reason == ErrorCodes.ReportedPhotoChanged)
        {
            await _reports.MarkObsoleteAsync([report.Id], now, CancellationToken.None);
            throw;
        }

        await _notices.TellOwnerPhotoRemovedAsync(owner!, report.Kind, rule, now);
        await _notices.TellReportersAsync(decision!.Decided, decision.ReportersToTell, owner!.Handle);
    }

    internal static async Task<PhotoReport> OpenReportAsync(IPhotoReportRepository reports, string reportId, CancellationToken ct)
    {
        var report = await reports.GetAsync(reportId, ct) ?? throw Errors.PhotoReportNotFound();
        return report.Status == PhotoReportStatus.Open ? report : throw Errors.PhotoReportDecided();
    }

    internal static async Task<PhotoReportDecision> DecideAsync(
        IPhotoReportRepository reports,
        PhotoReport current,
        PhotoReportStatus status,
        ModerationRule? rule,
        DateTimeOffset at,
        CancellationToken ct)
    {
        var decided = current.Decided(status, rule, at);
        if (!await reports.SaveDecisionAsync(decided, ct))
            throw Errors.PhotoReportDecided();
        return new PhotoReportDecision(decided, current.ReportersToTell());
    }

    private Task<User> TakeDownAsync(PhotoReport report, CancellationToken ct) =>
        report.Kind == ReportedPhotoKind.Banner
            ? _banners.DeleteReportedPhotoAsync(report.OwnerUserId, report.PhotoKey, ct)
            : _avatars.RemoveReportedAsync(report.OwnerUserId, report.PhotoKey, ct);
}
