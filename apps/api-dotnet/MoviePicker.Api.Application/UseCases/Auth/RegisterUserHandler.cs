using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth;

public sealed class RegisterUserHandler : IRegisterUserHandler
{
    private readonly IUserRepository _users;
    private readonly IPasswordHasher _passwordHasher;
    private readonly ILogger<RegisterUserHandler> _logger;
    private readonly TimeProvider _clock;
    private readonly IEmailVerificationMailer _verificationMailer;
    private readonly IAdminAlerts _adminAlerts;

    public RegisterUserHandler(
        IUserRepository users,
        IPasswordHasher passwordHasher,
        ILogger<RegisterUserHandler> logger,
        TimeProvider clock,
        IEmailVerificationMailer verificationMailer,
        IAdminAlerts adminAlerts)
    {
        _users = users;
        _passwordHasher = passwordHasher;
        _logger = logger;
        _clock = clock;
        _verificationMailer = verificationMailer;
        _adminAlerts = adminAlerts;
    }

    public async Task<RegisterResponse> HandleAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var displayErr = AuthInputValidation.ValidateDisplayName(request.DisplayName);
        if (displayErr is not null)
            throw displayErr;

        var pwdErr = AuthInputValidation.ValidatePassword(request.Password);
        if (pwdErr is not null)
            throw pwdErr;

        if (AuthInputValidation.ValidateEmail(request.Email) is { } emailErr)
            throw emailErr;

        var email = request.Email.Trim();
        if (await _users.GetByEmailAsync(email, ct) is not null)
            throw Errors.EmailTaken();

        var displayName = AuthInputValidation.CleanDisplayName(request.DisplayName);
        var now = _clock.GetUtcNow();

        var created = await HandleAllocator.CreateWithUniqueHandleAsync(
            _users,
            displayName,
            handle =>
            {
                var draft = new User
                {
                    Email = email,
                    DisplayName = displayName,
                    Handle = handle,
                    IsProfilePublic = true,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                return draft with { PasswordHash = _passwordHasher.Hash(request.Password) };
            },
            ct);

        _logger.LogInformation("User registered: {UserId}", created.Id);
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
            _logger.LogError(ex, "Confirmation email not issued for {UserId}, the account stays open", created.Id);
        }
    }
}
