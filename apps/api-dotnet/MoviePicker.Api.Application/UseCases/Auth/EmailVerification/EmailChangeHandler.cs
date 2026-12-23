using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public interface IEmailChangeHandler
{
    Task RequestAsync(
        string userId,
        EmailChangeRequest request,
        bool recentlyAuthenticated,
        bool openedByPasskey,
        CancellationToken ct = default);

    Task ResendAsync(string userId, EmailVerificationRequest request, CancellationToken ct = default);

    Task CancelAsync(string userId, CancellationToken ct = default);
}

public sealed class EmailChangeHandler : IEmailChangeHandler
{
    public const string QuotaScope = "email-change";
    public const int MaxPerAccountPerDay = 5;

    private static readonly TimeSpan QuotaWindow = TimeSpan.FromDays(1);

    private readonly IUserRepository _users;
    private readonly IEmailVerificationTokenRepository _tokens;
    private readonly IPasswordHasher _passwordHasher;
    private readonly IEmailVerificationMailer _mailer;
    private readonly AdminPasskeyChanges _adminPasskeys;
    private readonly ISharedQuota _quota;
    private readonly TimeProvider _clock;
    private readonly ILogger<EmailChangeHandler> _logger;

    public EmailChangeHandler(
        IUserRepository users,
        IEmailVerificationTokenRepository tokens,
        IPasswordHasher passwordHasher,
        IEmailVerificationMailer mailer,
        AdminPasskeyChanges adminPasskeys,
        ISharedQuota quota,
        TimeProvider clock,
        ILogger<EmailChangeHandler> logger)
    {
        _users = users;
        _tokens = tokens;
        _passwordHasher = passwordHasher;
        _mailer = mailer;
        _adminPasskeys = adminPasskeys;
        _quota = quota;
        _clock = clock;
        _logger = logger;
    }

    public async Task RequestAsync(
        string userId,
        EmailChangeRequest request,
        bool recentlyAuthenticated,
        bool openedByPasskey,
        CancellationToken ct = default)
    {
        var user = await LoadAsync(userId, ct);
        ConfirmIdentity(user, request.CurrentPassword, recentlyAuthenticated, openedByPasskey);
        if (AuthInputValidation.ValidateEmail(request.NewEmail) is { } invalid)
            throw invalid;

        var newAddress = request.NewEmail.Trim().ToLowerInvariant();
        if (string.Equals(newAddress, user.Email, StringComparison.OrdinalIgnoreCase))
            throw Errors.EmailUnchanged();
        if (await _users.GetByEmailAsync(newAddress, ct) is not null)
            throw Errors.EmailTaken();
        if (!await _quota.TryConsumeAsync(QuotaScope, user.Id, MaxPerAccountPerDay, QuotaWindow, ct))
            throw Errors.EmailConfirmationDailyLimit(MaxPerAccountPerDay);

        var waiting = await _users.UpdateAsync(
            user with { PendingEmail = newAddress, UpdatedAt = _clock.GetUtcNow() }, ct);
        var sending = await _mailer.SendToPendingAddressAsync(waiting, again: false, request.Locale, ct);
        if (sending != EmailVerificationSending.Sent)
            await _users.UpdateAsync(waiting with { PendingEmail = user.PendingEmail }, ct);
        EmailVerificationRefusals.ThrowUnlessSent(sending);
        _logger.LogInformation("EmailChange: link sent for {UserId}", LogText.SingleLine(user.Id));
    }

    public async Task ResendAsync(string userId, EmailVerificationRequest request, CancellationToken ct = default)
    {
        var user = await LoadAsync(userId, ct);
        if (user.PendingEmail is null)
            throw Errors.EmailChangeNotFound();
        EmailVerificationRefusals.ThrowUnlessSent(
            await _mailer.SendToPendingAddressAsync(user, again: true, request.Locale, ct));
    }

    public async Task CancelAsync(string userId, CancellationToken ct = default)
    {
        var user = await LoadAsync(userId, ct);
        if (user.PendingEmail is null)
            return;
        var now = _clock.GetUtcNow();
        await _users.UpdateAsync(user with { PendingEmail = null, UpdatedAt = now }, ct);
        await _tokens.ConsumeAllForUserAsync(user.Id, now, ct);
        _logger.LogInformation("EmailChange: cancelled for {UserId}", LogText.SingleLine(user.Id));
    }

    private void ConfirmIdentity(User user, string? currentPassword, bool recentlyAuthenticated, bool openedByPasskey)
    {
        _adminPasskeys.RequirePasskeySession(user, openedByPasskey, recentlyAuthenticated);
        if (string.IsNullOrEmpty(user.PasswordHash))
        {
            if (!recentlyAuthenticated)
                throw Errors.ReauthenticationRequired();
            return;
        }

        if (_passwordHasher.Verify(user.PasswordHash, currentPassword ?? string.Empty) == PasswordVerification.Failed)
            throw Errors.CurrentPasswordIncorrect();
    }

    private async Task<User> LoadAsync(string userId, CancellationToken ct) =>
        await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
}
