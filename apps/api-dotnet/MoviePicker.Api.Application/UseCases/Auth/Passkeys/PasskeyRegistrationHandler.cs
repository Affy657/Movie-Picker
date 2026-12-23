using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public interface IPasskeyRegistrationHandler
{
    Task<PasskeyOptionsResponse> StartAsync(
        string userId,
        StartPasskeyRegistrationRequest request,
        bool recentlyAuthenticated,
        bool openedByPasskey = false,
        CancellationToken ct = default);

    Task<PasskeyResponse> FinishAsync(
        string userId,
        FinishPasskeyCeremonyRequest request,
        string? userAgent,
        bool recentlyAuthenticated,
        bool openedByPasskey,
        CancellationToken ct = default);
}

public sealed class PasskeyRegistrationHandler : IPasskeyRegistrationHandler
{
    private readonly IUserRepository _users;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IPasskeyCeremony _ceremony;
    private readonly PasskeyCeremonyTokens _tokens;
    private readonly AdminPasskeyChanges _adminPasskeys;
    private readonly ISecurityAlertMailer _securityAlerts;
    private readonly TimeProvider _clock;
    private readonly ILogger<PasskeyRegistrationHandler> _logger;

    public PasskeyRegistrationHandler(
        IUserRepository users,
        IPasswordHasher passwordHasher,
        IPasskeyCeremony ceremony,
        PasskeyCeremonyTokens tokens,
        AdminPasskeyChanges adminPasskeys,
        ISecurityAlertMailer securityAlerts,
        TimeProvider clock,
        ILogger<PasskeyRegistrationHandler> logger)
    {
        _users = users;
        _passwordHasher = passwordHasher;
        _ceremony = ceremony;
        _tokens = tokens;
        _adminPasskeys = adminPasskeys;
        _securityAlerts = securityAlerts;
        _clock = clock;
        _logger = logger;
    }

    public async Task<PasskeyOptionsResponse> StartAsync(
        string userId,
        StartPasskeyRegistrationRequest request,
        bool recentlyAuthenticated,
        bool openedByPasskey = false,
        CancellationToken ct = default)
    {
        var user = await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
        if (user.Passkeys.Count >= PasskeyRules.MaxPerAccount)
            throw Errors.PasskeyLimitReached();
        ConfirmIdentity(user, request.CurrentPassword, recentlyAuthenticated, openedByPasskey);

        var userHandle = user.PasskeyUserHandle ?? PasskeyMapping.NewUserHandle();
        var start = _ceremony.StartRegistration(
            new PasskeyRegistrant(userHandle, user.Email, user.DisplayName),
            user.Passkeys.Select(p => p.CredentialId).ToList());
        var token = _tokens.Issue(new PasskeyCeremonyTicket(
            PasskeyCeremonyTokens.NewId(),
            PasskeyCeremonyKind.Registration,
            start.State,
            UserId: user.Id,
            UserHandle: userHandle));
        return new PasskeyOptionsResponse { Options = start.Options, Token = token };
    }

    public async Task<PasskeyResponse> FinishAsync(
        string userId,
        FinishPasskeyCeremonyRequest request,
        string? userAgent,
        bool recentlyAuthenticated,
        bool openedByPasskey,
        CancellationToken ct = default)
    {
        var ticket = await _tokens.RedeemAsync(request.Token, PasskeyCeremonyKind.Registration, ct);
        if (ticket.UserId != userId || string.IsNullOrEmpty(ticket.UserHandle))
            throw Errors.PasskeyCeremonyExpired();

        var registered = await _ceremony.FinishRegistrationAsync(ticket.State, request.Credential, ct);

        var user = await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
        _adminPasskeys.RequirePasskeySession(user, openedByPasskey, recentlyAuthenticated);
        if (user.PasskeyUserHandle is { } stored && stored != ticket.UserHandle)
            throw Errors.PasskeyCeremonyExpired();
        if (user.Passkeys.Count >= PasskeyRules.MaxPerAccount)
            throw Errors.PasskeyLimitReached();
        if (await _users.GetByPasskeyCredentialIdAsync(registered.CredentialId, ct) is not null)
            throw Errors.PasskeyAlreadyRegistered();

        var now = _clock.GetUtcNow();
        var passkey = PasskeyMapping.NewPasskey(registered, userAgent, now);
        await _adminPasskeys.SaveAsync(
            user,
            AdminAction.AdminPasskeyAdded,
            passkey.Id,
            token => _users.UpdateAsync(user with
            {
                Passkeys = [.. user.Passkeys, passkey],
                PasskeyUserHandle = ticket.UserHandle,
                UpdatedAt = now
            }, token),
            ct);

        if (!_adminPasskeys.IsAdmin(user))
            await _securityAlerts.SendAsync(user, SecurityAlert.PasskeyAdded, passkey, ct);

        _logger.LogInformation(
            "Passkey added for {UserId} ({Authenticator})",
            LogText.SingleLine(user.Id),
            passkey.Authenticator);
        return PasskeyMapping.ToResponse(passkey);
    }

    private void ConfirmIdentity(User user, string? currentPassword, bool recentlyAuthenticated, bool openedByPasskey)
    {
        _adminPasskeys.RequirePasskeySession(user, openedByPasskey, recentlyAuthenticated);
        if (recentlyAuthenticated)
            return;
        if (string.IsNullOrEmpty(user.PasswordHash))
            throw Errors.ReauthenticationRequired();
        if (_passwordHasher.Verify(user.PasswordHash, currentPassword ?? string.Empty) == PasswordVerification.Failed)
            throw Errors.CurrentPasswordIncorrect();
    }
}
