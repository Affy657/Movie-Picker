using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.PasswordReset;

public sealed class ConfirmPasswordResetHandler : IConfirmPasswordResetHandler
{
    private const string SuccessMessage = "Password reset, sign in with your new password";

    private readonly IUserRepository _users;
    private readonly IPasswordResetTokenRepository _tokens;
    private readonly IPasswordHasher _passwordHasher;
    private readonly AccountAccessRevocation _access;
    private readonly AdminPasskeyChanges _adminPasskeys;
    private readonly ISecurityAlertMailer _securityAlerts;
    private readonly TimeProvider _clock;
    private readonly ILogger<ConfirmPasswordResetHandler> _logger;

    public ConfirmPasswordResetHandler(
        IUserRepository users,
        IPasswordResetTokenRepository tokens,
        IPasswordHasher passwordHasher,
        AccountAccessRevocation access,
        AdminPasskeyChanges adminPasskeys,
        ISecurityAlertMailer securityAlerts,
        TimeProvider clock,
        ILogger<ConfirmPasswordResetHandler> logger)
    {
        _users = users;
        _tokens = tokens;
        _passwordHasher = passwordHasher;
        _access = access;
        _adminPasskeys = adminPasskeys;
        _securityAlerts = securityAlerts;
        _clock = clock;
        _logger = logger;
    }

    public async Task<PasswordResetConfirmResponse> HandleAsync(PasswordResetConfirmRequest request, CancellationToken ct = default)
    {
        var token = (request.Token ?? "").Trim();
        if (string.IsNullOrEmpty(token))
            throw Errors.InvalidResetToken();

        var pwdErr = AuthInputValidation.ValidatePassword(request.NewPassword);
        if (pwdErr is not null)
            throw pwdErr;

        var hash = PasswordResetTokenFactory.Hash(token);
        var stored = await _tokens.GetByTokenHashAsync(hash, ct);
        if (stored is null)
        {
            _logger.LogWarning("PasswordReset.Confirm: token not found / expired / consumed");
            throw Errors.InvalidResetToken();
        }

        var user = await _users.GetByIdAsync(stored.UserId, ct);
        if (user is null)
        {
            _logger.LogWarning("PasswordReset.Confirm: user gone (userId={UserId}, tokenId={TokenId})", stored.UserId, stored.Id);
            throw Errors.InvalidResetToken();
        }

        var now = _clock.GetUtcNow();
        var newPasswordHash = _passwordHasher.Hash(request.NewPassword);
        var keepsThePasskeys = _adminPasskeys.IsAdmin(user);
        var updated = user with
        {
            PasswordHash = newPasswordHash,
            Identities = [],
            Passkeys = keepsThePasskeys ? user.Passkeys : [],
            PasskeyUserHandle = keepsThePasskeys ? user.PasskeyUserHandle : null,
            EmailVerifiedAt = user.EmailVerifiedAt ?? now,
            PendingEmail = null,
            UpdatedAt = now
        };
        await _adminPasskeys.SaveAsync(
            user,
            AdminAction.AdminPasswordReset,
            null,
            async token =>
            {
                await _users.UpdateAsync(updated, token);
                await _tokens.MarkConsumedAsync(stored.Id, now, token);
                await _tokens.InvalidateActiveForUserAsync(stored.UserId, now, token);
            },
            ct);

        var revoked = await _access.RevokeEverythingAsync(stored.UserId, ct);

        if (!keepsThePasskeys)
            await _securityAlerts.SendAsync(user, SecurityAlert.PasswordChanged, ct: ct);

        _logger.LogInformation(
            "PasswordReset.Confirm: success (userId={UserId}, tokenId={TokenId}, invalidatedSessions={Sessions}, unlinkedIdentities={Identities}, removedPasskeys={Passkeys}, revokedPushSubscriptions={PushSubscriptions}, revokedAssistants={Assistants})",
            user.Id, stored.Id, revoked.Sessions, user.Identities.Count, user.Passkeys.Count - updated.Passkeys.Count, revoked.PushSubscriptions, revoked.AssistantConnections);

        return new PasswordResetConfirmResponse { Message = SuccessMessage };
    }
}
