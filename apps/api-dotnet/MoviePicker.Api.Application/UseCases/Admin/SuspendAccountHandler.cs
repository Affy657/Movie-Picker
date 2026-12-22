using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface ISuspendAccountHandler
{
    Task HandleAsync(string adminUserId, string accountId, AdminSuspendAccountRequest request, CancellationToken ct = default);
}

public sealed class SuspendAccountHandler : ISuspendAccountHandler
{
    private readonly IUserRepository _users;
    private readonly IAdminDirectory _admins;
    private readonly IAdminAuditJournal _journal;
    private readonly IAuthSessionInvalidator _sessions;
    private readonly IAssistantConnectionRepository _assistantConnections;
    private readonly IAssistantAuthorizationRepository _assistantAuthorizations;
    private readonly ModerationNotices _notices;
    private readonly TimeProvider _clock;

    public SuspendAccountHandler(
        IUserRepository users,
        IAdminDirectory admins,
        IAdminAuditJournal journal,
        IAuthSessionInvalidator sessions,
        IAssistantConnectionRepository assistantConnections,
        IAssistantAuthorizationRepository assistantAuthorizations,
        ModerationNotices notices,
        TimeProvider clock)
    {
        _users = users;
        _admins = admins;
        _journal = journal;
        _sessions = sessions;
        _assistantConnections = assistantConnections;
        _assistantAuthorizations = assistantAuthorizations;
        _notices = notices;
        _clock = clock;
    }

    public async Task HandleAsync(string adminUserId, string accountId, AdminSuspendAccountRequest request, CancellationToken ct = default)
    {
        var rule = ModerationRules.Parse(request.Rule) ?? throw Errors.UnknownModerationRule();
        if (accountId == adminUserId)
            throw Errors.CannotSuspendSelf();
        if (_admins.IsAdmin(accountId))
            throw Errors.CannotSuspendAdmin();
        Suspendable(await _users.GetByIdAsync(accountId, ct));

        var suspension = new AccountSuspension(_clock.GetUtcNow(), rule);
        User? suspended = null;
        await _journal.RecordAsync(
            new AdminAuditRecord(adminUserId, AdminAction.AdminAccountSuspended, accountId, ModerationAuditReason.OfAccount(rule, request.Note)),
            async token =>
            {
                var current = Suspendable(await _users.GetByIdAsync(accountId, token));
                suspended = await _users.UpdateAsync(current with { Suspension = suspension, UpdatedAt = suspension.Since }, token);
                await _assistantConnections.DeleteByUserIdAsync(accountId, token);
                await _assistantAuthorizations.DeleteByUserIdAsync(accountId, token);
                await _sessions.InvalidateAllForUserAsync(accountId, token);
            },
            ct);

        await _sessions.InvalidateAllForUserAsync(accountId, CancellationToken.None);
        await _assistantConnections.DeleteByUserIdAsync(accountId, CancellationToken.None);
        await _notices.TellSuspendedAsync(suspended!, rule, suspension.Since);
    }

    private static User Suspendable(User? account)
    {
        if (account is null)
            throw Errors.UserNotFound();
        if (account.IsGuest)
            throw Errors.CannotSuspendGuest();
        return account.Suspension is null ? account : throw Errors.AccountAlreadySuspended();
    }
}
