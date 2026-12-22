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
    private readonly MoviePickerOptions _options;
    private readonly ILogger<ModerationNotices> _logger;

    public ModerationNotices(
        IUserRepository users,
        IEmailSender email,
        IOptions<MoviePickerOptions> options,
        ILogger<ModerationNotices> logger)
    {
        _users = users;
        _email = email;
        _options = options.Value;
        _logger = logger;
    }

    private string SiteUrl => _options.ResolvedWebBaseUrl();

    private string Contact => _options.ContactEmailAddress;

    public Task TellOwnerPhotoRemovedAsync(User owner, ReportedPhotoKind kind, ModerationRule rule, DateTimeOffset at)
    {
        var photo = ReportedPhotos.CodeOf(kind);
        var date = ServerCopy.ModerationEmail.DateOf(at);
        var number = ModerationRules.NumberOf(rule);
        return SendAsync(
            owner,
            ServerCopy.ModerationEmail.PhotoRemovedSubjectOf(photo),
            ServerCopy.ModerationEmail.PhotoRemovedHtmlBody(photo, date, number, Contact, SiteUrl),
            ServerCopy.ModerationEmail.PhotoRemovedTextBody(photo, date, number, Contact, SiteUrl),
            PhotoRemovedTag);
    }

    public async Task TellReportersAsync(PhotoReport decided, IReadOnlyList<PhotoReporter> reporters, string ownerHandle)
    {
        if (reporters.Count == 0)
            return;
        var accounts = await _users.ListByIdsAsync([.. reporters.Select(reporter => reporter.UserId)], CancellationToken.None);
        foreach (var account in accounts)
            await TellReporterAsync(decided, account, ownerHandle);
    }

    public Task TellSuspendedAsync(User account, ModerationRule rule, DateTimeOffset at)
    {
        var date = ServerCopy.ModerationEmail.DateOf(at);
        var number = ModerationRules.NumberOf(rule);
        return SendAsync(
            account,
            ServerCopy.ModerationEmail.SuspendedSubject,
            ServerCopy.ModerationEmail.SuspendedHtmlBody(account.Handle, date, number, Contact, SiteUrl),
            ServerCopy.ModerationEmail.SuspendedTextBody(account.Handle, date, number, Contact, SiteUrl),
            AccountSuspendedTag);
    }

    public Task TellReactivatedAsync(User account, DateTimeOffset at)
    {
        var date = ServerCopy.ModerationEmail.DateOf(at);
        return SendAsync(
            account,
            ServerCopy.ModerationEmail.ReactivatedSubject,
            ServerCopy.ModerationEmail.ReactivatedHtmlBody(account.Handle, date, SiteUrl),
            ServerCopy.ModerationEmail.ReactivatedTextBody(account.Handle, date, SiteUrl),
            AccountReactivatedTag);
    }

    private Task TellReporterAsync(PhotoReport decided, User reporter, string ownerHandle)
    {
        var photo = ReportedPhotos.CodeOf(decided.Kind);
        var reportedOn = ServerCopy.ModerationEmail.DateOf(decided.FirstReportOf(reporter.Id));
        var decidedOn = ServerCopy.ModerationEmail.DateOf(decided.DecidedAt ?? decided.LastReportedAt);
        if (decided is { Status: PhotoReportStatus.Removed, Rule: { } rule })
        {
            var number = ModerationRules.NumberOf(rule);
            return SendAsync(
                reporter,
                ServerCopy.ModerationEmail.ReportHandledSubject,
                ServerCopy.ModerationEmail.ReportRemovedHtmlBody(photo, ownerHandle, reportedOn, decidedOn, number, SiteUrl),
                ServerCopy.ModerationEmail.ReportRemovedTextBody(photo, ownerHandle, reportedOn, decidedOn, number, SiteUrl),
                ReportHandledTag);
        }
        return SendAsync(
            reporter,
            ServerCopy.ModerationEmail.ReportHandledSubject,
            ServerCopy.ModerationEmail.ReportKeptHtmlBody(photo, ownerHandle, reportedOn, decidedOn, Contact, SiteUrl),
            ServerCopy.ModerationEmail.ReportKeptTextBody(photo, ownerHandle, reportedOn, decidedOn, Contact, SiteUrl),
            ReportHandledTag);
    }

    private async Task SendAsync(User recipient, string subject, string html, string text, string tag)
    {
        if (string.IsNullOrWhiteSpace(recipient.Email))
        {
            _logger.LogWarning("Moderation: {UserId} has no e-mail address, the {Tag} notice was not sent", recipient.Id, tag);
            return;
        }
        try
        {
            await _email.SendAsync(new EmailMessage(recipient.Email, subject, html, text, tag), CancellationToken.None);
        }
        catch (EmailDeliveryException ex)
        {
            _logger.LogError(ex, "Moderation: the {Tag} notice to {UserId} could not be sent", tag, recipient.Id);
        }
    }
}
