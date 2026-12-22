using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public interface IPasskeySignUpHandler
{
    Task<PasskeyOptionsResponse> StartAsync(StartPasskeySignUpRequest request, CancellationToken ct = default);

    Task<RegisterResponse> FinishAsync(FinishPasskeyCeremonyRequest request, string? userAgent, CancellationToken ct = default);
}

public sealed class PasskeySignUpHandler : IPasskeySignUpHandler
{
    private readonly IUserRepository _users;
    private readonly IPasskeyCeremony _ceremony;
    private readonly PasskeyCeremonyTokens _tokens;
    private readonly IEmailVerificationMailer _verificationMailer;
    private readonly IAdminAlerts _adminAlerts;
    private readonly TimeProvider _clock;
    private readonly ILogger<PasskeySignUpHandler> _logger;

    public PasskeySignUpHandler(
        IUserRepository users,
        IPasskeyCeremony ceremony,
        PasskeyCeremonyTokens tokens,
        IEmailVerificationMailer verificationMailer,
        IAdminAlerts adminAlerts,
        TimeProvider clock,
        ILogger<PasskeySignUpHandler> logger)
    {
        _users = users;
        _ceremony = ceremony;
        _tokens = tokens;
        _verificationMailer = verificationMailer;
        _adminAlerts = adminAlerts;
        _clock = clock;
        _logger = logger;
    }

    public async Task<PasskeyOptionsResponse> StartAsync(StartPasskeySignUpRequest request, CancellationToken ct = default)
    {
        if (AuthInputValidation.ValidateDisplayName(request.DisplayName) is { } displayErr)
            throw displayErr;
        if (AuthInputValidation.ValidateEmail(request.Email) is { } emailErr)
            throw emailErr;

        var email = request.Email.Trim();
        if (await _users.GetByEmailAsync(email, ct) is not null)
            throw Errors.EmailTaken();

        var displayName = AuthInputValidation.CleanDisplayName(request.DisplayName);
        var userHandle = PasskeyMapping.NewUserHandle();
        var start = _ceremony.StartRegistration(new PasskeyRegistrant(userHandle, email, displayName), []);
        var token = _tokens.Issue(new PasskeyCeremonyTicket(
            PasskeyCeremonyTokens.NewId(),
            PasskeyCeremonyKind.SignUp,
            start.State,
            UserHandle: userHandle,
            Email: email,
            DisplayName: displayName));
        return new PasskeyOptionsResponse { Options = start.Options, Token = token };
    }

    public async Task<RegisterResponse> FinishAsync(FinishPasskeyCeremonyRequest request, string? userAgent, CancellationToken ct = default)
    {
        var ticket = await _tokens.RedeemAsync(request.Token, PasskeyCeremonyKind.SignUp, ct);
        if (string.IsNullOrEmpty(ticket.Email) || string.IsNullOrEmpty(ticket.DisplayName) || string.IsNullOrEmpty(ticket.UserHandle))
            throw Errors.PasskeyCeremonyExpired();

        var registered = await _ceremony.FinishRegistrationAsync(ticket.State, request.Credential, ct);
        if (await _users.GetByEmailAsync(ticket.Email, ct) is not null)
            throw Errors.EmailTaken();
        if (await _users.GetByPasskeyCredentialIdAsync(registered.CredentialId, ct) is not null)
            throw Errors.PasskeyAlreadyRegistered();

        var now = _clock.GetUtcNow();
        var passkey = PasskeyMapping.NewPasskey(registered, userAgent, now);
        var created = await HandleAllocator.CreateWithUniqueHandleAsync(
            _users,
            ticket.DisplayName,
            handle => new User
            {
                Email = ticket.Email,
                DisplayName = ticket.DisplayName,
                Handle = handle,
                IsProfilePublic = true,
                Passkeys = [passkey],
                PasskeyUserHandle = ticket.UserHandle,
                CreatedAt = now,
                UpdatedAt = now
            },
            ct);

        _logger.LogInformation("User registered with a passkey: {UserId}", LogText.SingleLine(created.Id));
        await SendConfirmationEmailAsync(created, request.Locale, ct);
        await _adminAlerts.AccountCreatedAsync(created, ct);
        return new RegisterResponse { UserId = created.Id, DisplayName = created.DisplayName };
    }

    private async Task SendConfirmationEmailAsync(User created, string? locale, CancellationToken ct)
    {
        try
        {
            await _verificationMailer.SendAsync(created, locale, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "Confirmation email not issued for {UserId}, the account stays open", LogText.SingleLine(created.Id));
        }
    }
}
