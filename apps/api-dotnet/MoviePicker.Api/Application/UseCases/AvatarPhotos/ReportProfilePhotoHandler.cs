using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.AvatarPhotos;

public interface IReportProfilePhotoHandler
{
    Task HandleAsync(
        string reporterId,
        string handle,
        ReportProfilePhotoRequest request,
        string apiPublicBaseUrl,
        CancellationToken ct = default);
}

public sealed class ReportProfilePhotoHandler : IReportProfilePhotoHandler
{
    public const string ReportedPhotoScope = "photo-report";
    public const string ModerationAlertScope = "photo-report-email";
    public const int MaxModerationAlertsPerDay = 20;
    public const string ReportedLogMessage = "PhotoReport: the {Photo} {Key} of {OwnerId} was reported by {ReporterId}";

    private const string EmailTag = "photo-report";
    private const string ModerationInbox = "moderation";

    private static readonly TimeSpan Day = TimeSpan.FromDays(1);

    private readonly IUserRepository _users;
    private readonly IPhotoReportRepository _reports;
    private readonly IEmailSender _email;
    private readonly ISharedQuota _quota;
    private readonly TimeProvider _clock;
    private readonly MoviePickerOptions _options;
    private readonly ILogger<ReportProfilePhotoHandler> _logger;

    public ReportProfilePhotoHandler(
        IUserRepository users,
        IPhotoReportRepository reports,
        IEmailSender email,
        ISharedQuota quota,
        TimeProvider clock,
        IOptions<MoviePickerOptions> options,
        ILogger<ReportProfilePhotoHandler> logger)
    {
        _users = users;
        _reports = reports;
        _email = email;
        _quota = quota;
        _clock = clock;
        _options = options.Value;
        _logger = logger;
    }

    public async Task HandleAsync(
        string reporterId,
        string handle,
        ReportProfilePhotoRequest request,
        string apiPublicBaseUrl,
        CancellationToken ct = default)
    {
        var owner = await PublicProfileGuard.RequirePublicUserAsync(_users, handle, ct);
        if (owner.Id == reporterId)
            throw Errors.SelfPhotoReport();

        if (ShownPhoto(owner, request.Photo) is not { } photo)
        {
            _logger.LogInformation("PhotoReport: a photo of {OwnerId} no longer shown was reported", owner.Id);
            return;
        }

        _logger.LogInformation(ReportedLogMessage, photo.Code, photo.Key, owner.Id, LogText.SingleLine(reporterId));
        var report = await _reports.RecordAsync(
            new PhotoReportSubmission(owner.Id, photo.Kind, photo.Key, reporterId, _clock.GetUtcNow()),
            ct);
        if (report.Status != PhotoReportStatus.Open)
            return;
        if (!await _quota.TryConsumeAsync(ReportedPhotoScope, photo.Key, 1, Day, ct))
            return;
        if (!await _quota.TryConsumeAsync(ModerationAlertScope, ModerationInbox, MaxModerationAlertsPerDay, Day, ct))
        {
            _logger.LogWarning(
                "PhotoReport: {Max} moderation e-mails already left today, the report of {Key} is only logged",
                MaxModerationAlertsPerDay,
                photo.Key);
            return;
        }

        await SendAsync(owner, photo, reporterId, apiPublicBaseUrl, ct);
    }

    private static ReportedPhoto? ShownPhoto(User owner, string photo)
    {
        var kind = photo == ReportProfilePhotoRequest.BannerPhoto ? ReportedPhotoKind.Banner : ReportedPhotoKind.Avatar;
        if (ReportedPhotos.ShownKeyOf(owner, kind) is not { } key)
            return null;
        var label = kind == ReportedPhotoKind.Banner ? ServerCopy.PhotoReportEmail.BannerPhoto : ServerCopy.PhotoReportEmail.AvatarPhoto;
        return new ReportedPhoto(kind, key, label);
    }

    private async Task SendAsync(User owner, ReportedPhoto photo, string reporterId, string apiPublicBaseUrl, CancellationToken ct)
    {
        var siteUrl = _options.ResolvedWebBaseUrl();
        var profileUrl = siteUrl + FrontRoutes.Profile(owner.Handle);
        var imageUrl = apiPublicBaseUrl.Trim().TrimEnd('/') + ReportedPhotos.ImagePathOf(photo.Kind, photo.Key);
        var consoleUrl = siteUrl + FrontRoutes.Admin;
        var message = new EmailMessage(
            _options.ContactEmailAddress,
            ServerCopy.PhotoReportEmail.Subject(photo.Label, owner.Handle),
            ServerCopy.PhotoReportEmail.HtmlBody(photo.Label, owner.Handle, profileUrl, imageUrl, reporterId, consoleUrl, siteUrl),
            ServerCopy.PhotoReportEmail.TextBody(photo.Label, owner.Handle, profileUrl, imageUrl, reporterId, consoleUrl),
            EmailTag);
        try
        {
            await _email.SendAsync(message, ct);
        }
        catch (EmailDeliveryException ex)
        {
            _logger.LogError(
                ex,
                "PhotoReport: the moderation e-mail about the {Photo} {Key} of {OwnerId} could not be sent",
                photo.Code,
                photo.Key,
                owner.Id);
        }
    }

    private sealed record ReportedPhoto(ReportedPhotoKind Kind, string Key, string Label)
    {
        public string Code => ReportedPhotos.CodeOf(Kind);
    }
}
