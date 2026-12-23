using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public sealed class ConfirmEmailVerificationHandler : IConfirmEmailVerificationHandler
{
    private readonly IUserRepository _users;
    private readonly IEmailVerificationTokenRepository _tokens;
    private readonly IPasswordResetTokenRepository _resetTokens;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ISecurityAlertMailer _securityAlerts;
    private readonly TimeProvider _clock;
    private readonly ILogger<ConfirmEmailVerificationHandler> _logger;

    public ConfirmEmailVerificationHandler(
        IUserRepository users,
        IEmailVerificationTokenRepository tokens,
        IPasswordResetTokenRepository resetTokens,
        IUnitOfWork unitOfWork,
        ISecurityAlertMailer securityAlerts,
        TimeProvider clock,
        ILogger<ConfirmEmailVerificationHandler> logger)
    {
        _users = users;
        _tokens = tokens;
        _resetTokens = resetTokens;
        _unitOfWork = unitOfWork;
        _securityAlerts = securityAlerts;
        _clock = clock;
        _logger = logger;
    }

    public async Task HandleAsync(EmailVerificationConfirmRequest request, CancellationToken ct = default)
    {
        var token = (request.Token ?? "").Trim();
        if (token.Length == 0)
            throw Errors.InvalidEmailVerificationToken();

        var now = _clock.GetUtcNow();
        var stored = await _tokens.FindUnexpiredAsync(PasswordResetTokenFactory.Hash(token), now, ct);
        if (stored is null)
        {
            _logger.LogWarning("EmailVerification.Confirm: token not found or expired");
            throw Errors.InvalidEmailVerificationToken();
        }

        var user = await _users.GetByIdAsync(stored.UserId, ct);
        if (user is null)
        {
            _logger.LogWarning("EmailVerification.Confirm: account gone (userId={UserId})", stored.UserId);
            throw Errors.InvalidEmailVerificationToken();
        }

        if (stored.NewAddressHash is not null)
        {
            await ChangeAddressAsync(user, stored, token, now, ct);
            return;
        }

        if (user.EmailVerifiedAt is null)
            await _users.MarkEmailVerifiedAsync(user.Id, now, ct);
        await _tokens.ConsumeAllForUserAsync(user.Id, now, ct);

        _logger.LogInformation(
            "EmailVerification.Confirm: address confirmed (userId={UserId}, tokenId={TokenId})",
            user.Id, stored.Id);
    }

    private async Task ChangeAddressAsync(
        User user, EmailVerificationToken stored, string token, DateTimeOffset now, CancellationToken ct)
    {
        if (NewAddressProof.Matches(stored.NewAddressHash, token, user.Email))
            return;

        if (user.PendingEmail is not { } newAddress
            || !NewAddressProof.Matches(stored.NewAddressHash, token, newAddress)
            || await _users.GetByEmailAsync(newAddress, ct) is not null)
        {
            _logger.LogWarning("EmailChange.Confirm: link no longer matches the account (userId={UserId}, tokenId={TokenId})", user.Id, stored.Id);
            throw Errors.InvalidEmailVerificationToken();
        }

        await _unitOfWork.ExecuteAsync(
            async work =>
            {
                await _users.UpdateAsync(
                    user with { Email = newAddress, EmailVerifiedAt = now, PendingEmail = null, UpdatedAt = now }, work);
                await _tokens.ConsumeAllForUserAsync(user.Id, now, work);
                await _resetTokens.InvalidateActiveForUserAsync(user.Id, now, work);
            },
            ct);
        _logger.LogInformation(
            "EmailChange.Confirm: address changed (userId={UserId}, tokenId={TokenId})", user.Id, stored.Id);
        await _securityAlerts.SendAddressChangedAsync(user, newAddress, ct);
    }
}
