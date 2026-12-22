using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.AvatarPhotos;

public interface IReportProfilePhotoHandler
{
    Task HandleAsync(string reporterId, string handle, ReportProfilePhotoRequest request, CancellationToken ct = default);
}

public sealed class ReportProfilePhotoHandler : IReportProfilePhotoHandler
{
    public const string ReportedLogMessage = "PhotoReport: the {Photo} {Key} of {OwnerId} was reported by {ReporterId}";

    private readonly IUserRepository _users;
    private readonly IPhotoReportRepository _reports;
    private readonly IAdminAlerts _alerts;
    private readonly TimeProvider _clock;
    private readonly ILogger<ReportProfilePhotoHandler> _logger;

    public ReportProfilePhotoHandler(
        IUserRepository users,
        IPhotoReportRepository reports,
        IAdminAlerts alerts,
        TimeProvider clock,
        ILogger<ReportProfilePhotoHandler> logger)
    {
        _users = users;
        _reports = reports;
        _alerts = alerts;
        _clock = clock;
        _logger = logger;
    }

    public async Task HandleAsync(string reporterId, string handle, ReportProfilePhotoRequest request, CancellationToken ct = default)
    {
        var owner = await PublicProfileGuard.RequirePublicUserAsync(_users, handle, ct);
        if (owner.Id == reporterId)
            throw Errors.SelfPhotoReport();

        var kind = request.Photo == ReportProfilePhotoRequest.BannerPhoto ? ReportedPhotoKind.Banner : ReportedPhotoKind.Avatar;
        if (ReportedPhotos.ShownKeyOf(owner, kind) is not { } key)
        {
            _logger.LogInformation("PhotoReport: a photo of {OwnerId} no longer shown was reported", owner.Id);
            return;
        }

        _logger.LogInformation(ReportedLogMessage, ReportedPhotos.CodeOf(kind), key, owner.Id, LogText.SingleLine(reporterId));
        var report = await _reports.RecordAsync(
            new PhotoReportSubmission(owner.Id, kind, key, reporterId, _clock.GetUtcNow()),
            ct);
        if (report.Status == PhotoReportStatus.Open && report.ReportCount == 1)
            await _alerts.PhotoReportedAsync(owner, kind, report.Id, ct);
    }
}
