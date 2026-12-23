using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public sealed class ModerationNotices
{
    public const string PhotoRemovedTag = "moderation-photo-removed";
    public const string ReportHandledTag = "moderation-report-handled";
    public const string AccountSuspendedTag = "moderation-account-suspended";
    public const string AccountReactivatedTag = "moderation-account-reactivated";

    private readonly IUserRepository _users;
    private readonly IEmailSender _email;
    private readonly IAdminAlerts _alerts;
    private readonly MoviePickerOptions _options;
    private readonly ILogger<ModerationNotices> _logger;

    public ModerationNotices(
        IUserRepository users,
        IEmailSender email,
        IAdminAlerts alerts,
        IOptions<MoviePickerOptions> options,
        ILogger<ModerationNotices> logger)
    {
        _users = users;
        _email = email;
        _alerts = alerts;
        _options = options.Value;
        _logger = logger;
    }

    private string SiteUrl => _options.ResolvedWebBaseUrl();

    private string Contact => _options.ContactEmailAddress;

    public Task TellOwnerPhotoRemovedAsync(User owner, ReportedPhotoKind kind, ModerationRule rule, DateTimeOffset at)
    {
        var email = ServerCopy.ModerationEmail.PhotoRemoved(
            ReportedPhotos.CodeOf(kind), ServerCopy.ModerationEmail.DateOf(at), ModerationRules.NumberOf(rule), Contact, SiteUrl);
        return SendAsync(owner, email, PhotoRemovedTag);
    }

    public async Task TellReportersAsync(PhotoReport decided, IReadOnlyList<PhotoReporter> reporters, string ownerHandle)
    {
        if (reporters.Count == 0)
            return;
        var accounts = await _users.ListByIdsAsync([.. reporters.Select(reporter => reporter.UserId)], CancellationToken.None);
        foreach (var account in accounts)
            await TellReporterAsync(decided, account, ownerHandle);
    }

    public Task TellSuspendedAsync(User account, ModerationRule rule, DateTimeOffset at) =>
        SendAsync(
            account,
            ServerCopy.ModerationEmail.Suspended(
                account.Handle, ServerCopy.ModerationEmail.DateOf(at), ModerationRules.NumberOf(rule), Contact, SiteUrl),
            AccountSuspendedTag);

    public Task TellReactivatedAsync(User account, DateTimeOffset at) =>
        SendAsync(
            account,
            ServerCopy.ModerationEmail.Reactivated(account.Handle, ServerCopy.ModerationEmail.DateOf(at), SiteUrl),
            AccountReactivatedTag);

    private Task TellReporterAsync(PhotoReport decided, User reporter, string ownerHandle)
    {
        var photo = ReportedPhotos.CodeOf(decided.Kind);
        var reportedOn = ServerCopy.ModerationEmail.DateOf(decided.FirstReportOf(reporter.Id));
        var decidedOn = ServerCopy.ModerationEmail.DateOf(decided.DecidedAt ?? decided.LastReportedAt);
        var email = decided is { Status: PhotoReportStatus.Removed, Rule: { } rule }
            ? ServerCopy.ModerationEmail.ReportRemoved(photo, ownerHandle, reportedOn, decidedOn, ModerationRules.NumberOf(rule), SiteUrl)
            : ServerCopy.ModerationEmail.ReportKept(photo, ownerHandle, reportedOn, decidedOn, Contact, SiteUrl);
        return SendAsync(reporter, email, ReportHandledTag);
    }

    private async Task SendAsync(User recipient, BrandedEmail email, string tag)
    {
        if (string.IsNullOrWhiteSpace(recipient.Email))
        {
            _logger.LogWarning("Moderation: {UserId} has no e-mail address, the {Tag} notice was not sent", recipient.Id, tag);
            await _alerts.ModerationEmailFailedAsync(recipient, tag, CancellationToken.None);
            return;
        }
        try
        {
            await _email.SendAsync(email.To(recipient.Email, tag), CancellationToken.None);
        }
        catch (EmailDeliveryException ex)
        {
            _logger.LogError(ex, "Moderation: the {Tag} notice to {UserId} could not be sent", tag, recipient.Id);
            await _alerts.ModerationEmailFailedAsync(recipient, tag, CancellationToken.None);
        }
    }
}
