using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public sealed class AdminPasskeyChanges
{
    public const string EmailTag = "admin-passkey-change";
    public const string ResetEmailTag = "admin-password-reset";

    private readonly IAdminDirectory _admins;
    private readonly IAdminAuditJournal _journal;
    private readonly IEmailSender _emailSender;
    private readonly MoviePickerOptions _options;
    private readonly ILogger<AdminPasskeyChanges> _logger;

    public AdminPasskeyChanges(
        IAdminDirectory admins,
        IAdminAuditJournal journal,
        IEmailSender emailSender,
        IOptions<MoviePickerOptions> options,
        ILogger<AdminPasskeyChanges> logger)
    {
        _admins = admins;
        _journal = journal;
        _emailSender = emailSender;
        _options = options.Value;
        _logger = logger;
    }

    public bool IsAdmin(User user) => _admins.IsAdmin(user.Id);

    public bool GuardsTheConsole(User user) => IsAdmin(user) && user.Passkeys.Count > 0;

    public void RequirePasskeySession(User user, bool openedByPasskey, bool recentlyAuthenticated)
    {
        if (!GuardsTheConsole(user))
            return;
        if (!openedByPasskey)
            throw Errors.AdminPasskeyChangeRequiresPasskey();
        if (!recentlyAuthenticated)
            throw Errors.ReauthenticationRequired();
    }

    public async Task SaveAsync(
        User user,
        AdminAction action,
        string? reason,
        Func<CancellationToken, Task> write,
        CancellationToken ct)
    {
        if (!IsAdmin(user))
        {
            await write(ct);
            return;
        }

        await _journal.RecordAsync(new AdminAuditRecord(user.Id, action, user.Id, reason), write, ct);
        await AlertAsync(user, action, ct);
    }

    private async Task AlertAsync(User user, AdminAction action, CancellationToken requestAborted)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
            return;
        var siteUrl = new Uri(_options.ResolvedWebBaseUrl()).GetLeftPart(UriPartial.Authority);
        try
        {
            await _emailSender.SendAsync(AlertFor(user.Email, action, siteUrl), CancellationToken.None);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !requestAborted.IsCancellationRequested)
        {
            _logger.LogWarning(
                ex,
                "AdminPasskey: alert not delivered for {UserId} (action={Action}, status={Status})",
                LogText.SingleLine(user.Id),
                AdminActionNames.Of(action),
                (ex as EmailDeliveryException)?.StatusCode);
        }
    }

    private static EmailMessage AlertFor(string email, AdminAction action, string siteUrl) => action switch
    {
        AdminAction.AdminPasskeyAdded => new EmailMessage(
            email,
            ServerCopy.AdminPasskeyEmail.AddedSubject,
            ServerCopy.AdminPasskeyEmail.AddedHtmlBody(siteUrl),
            ServerCopy.AdminPasskeyEmail.AddedTextBody(siteUrl),
            EmailTag),
        AdminAction.AdminPasswordReset => new EmailMessage(
            email,
            ServerCopy.AdminPasskeyEmail.ResetSubject,
            ServerCopy.AdminPasskeyEmail.ResetHtmlBody(siteUrl),
            ServerCopy.AdminPasskeyEmail.ResetTextBody(siteUrl),
            ResetEmailTag),
        _ => new EmailMessage(
            email,
            ServerCopy.AdminPasskeyEmail.RemovedSubject,
            ServerCopy.AdminPasskeyEmail.RemovedHtmlBody(siteUrl),
            ServerCopy.AdminPasskeyEmail.RemovedTextBody(siteUrl),
            EmailTag)
    };
}
