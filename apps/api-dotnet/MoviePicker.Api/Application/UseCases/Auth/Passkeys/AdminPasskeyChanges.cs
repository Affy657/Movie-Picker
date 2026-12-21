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

    public bool GuardsTheConsole(User user) => _admins.IsAdmin(user.Id) && user.Passkeys.Count > 0;

    public void RequirePasskeySession(User user, bool openedByPasskey)
    {
        if (GuardsTheConsole(user) && !openedByPasskey)
            throw Errors.AdminPasskeyChangeRequiresPasskey();
    }

    public async Task SaveAsync(
        User user,
        AdminAction action,
        string passkeyId,
        Func<CancellationToken, Task> write,
        CancellationToken ct)
    {
        if (!_admins.IsAdmin(user.Id))
        {
            await write(ct);
            return;
        }

        await _journal.RecordAsync(new AdminAuditRecord(user.Id, action, user.Id, passkeyId), write, ct);
        await AlertAsync(user, action == AdminAction.AdminPasskeyAdded, ct);
    }

    private async Task AlertAsync(User user, bool added, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
            return;
        var siteUrl = new Uri(_options.ResolvedWebBaseUrl()).GetLeftPart(UriPartial.Authority);
        try
        {
            await _emailSender.SendAsync(
                added
                    ? new EmailMessage(
                        user.Email,
                        ServerCopy.AdminPasskeyEmail.AddedSubject,
                        ServerCopy.AdminPasskeyEmail.AddedHtmlBody(siteUrl),
                        ServerCopy.AdminPasskeyEmail.AddedTextBody(siteUrl),
                        EmailTag)
                    : new EmailMessage(
                        user.Email,
                        ServerCopy.AdminPasskeyEmail.RemovedSubject,
                        ServerCopy.AdminPasskeyEmail.RemovedHtmlBody(siteUrl),
                        ServerCopy.AdminPasskeyEmail.RemovedTextBody(siteUrl),
                        EmailTag),
                ct);
        }
        catch (EmailDeliveryException ex)
        {
            _logger.LogWarning(
                ex,
                "AdminPasskey: alert not delivered for {UserId} (status={Status})",
                LogText.SingleLine(user.Id),
                ex.StatusCode);
        }
    }
}
