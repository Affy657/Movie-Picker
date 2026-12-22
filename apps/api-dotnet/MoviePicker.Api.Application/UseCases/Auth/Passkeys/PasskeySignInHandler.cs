using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public interface IPasskeySignInHandler
{
    PasskeyOptionsResponse Start();

    Task<PasskeySignInResponse> FinishAsync(FinishPasskeyCeremonyRequest request, CancellationToken ct = default);
}

public sealed class PasskeySignInHandler : IPasskeySignInHandler
{
    private readonly IUserRepository _users;
    private readonly IPasskeyCeremony _ceremony;
    private readonly PasskeyCeremonyTokens _tokens;
    private readonly TimeProvider _clock;
    private readonly ILogger<PasskeySignInHandler> _logger;

    public PasskeySignInHandler(
        IUserRepository users,
        IPasskeyCeremony ceremony,
        PasskeyCeremonyTokens tokens,
        TimeProvider clock,
        ILogger<PasskeySignInHandler> logger)
    {
        _users = users;
        _ceremony = ceremony;
        _tokens = tokens;
        _clock = clock;
        _logger = logger;
    }

    public PasskeyOptionsResponse Start()
    {
        var start = _ceremony.StartAssertion();
        var token = _tokens.Issue(new PasskeyCeremonyTicket(PasskeyCeremonyTokens.NewId(), PasskeyCeremonyKind.SignIn, start.State));
        return new PasskeyOptionsResponse { Options = start.Options, Token = token };
    }

    public async Task<PasskeySignInResponse> FinishAsync(FinishPasskeyCeremonyRequest request, CancellationToken ct = default)
    {
        var ticket = await _tokens.RedeemAsync(request.Token, PasskeyCeremonyKind.SignIn, ct);
        var claim = _ceremony.ReadAssertion(request.Credential) ?? throw Errors.PasskeyRejected();

        var user = await _users.GetByPasskeyCredentialIdAsync(claim.CredentialId, ct);
        var passkey = user?.Passkeys.FirstOrDefault(p => p.CredentialId == claim.CredentialId);
        if (user is null || passkey is null)
        {
            _logger.LogInformation("Passkey sign-in refused: the credential belongs to no account");
            throw Errors.PasskeyUnknown();
        }
        if (string.IsNullOrEmpty(user.PasskeyUserHandle))
            throw Errors.PasskeyRejected();

        var signCount = await _ceremony.FinishAssertionAsync(
            ticket.State,
            request.Credential,
            passkey.PublicKey,
            passkey.SignCount,
            user.PasskeyUserHandle,
            ct);

        SuspendedAccounts.RefuseSignIn(user);
        var now = _clock.GetUtcNow();
        var used = passkey with { SignCount = signCount, LastUsedAt = now };
        await _users.UpdateAsync(user with
        {
            Passkeys = user.Passkeys.Select(p => p.Id == passkey.Id ? used : p).ToList()
        }, ct);

        _logger.LogInformation("Passkey sign-in for {UserId}", LogText.SingleLine(user.Id));
        return new PasskeySignInResponse { UserId = user.Id, DisplayName = user.DisplayName, PasskeyId = passkey.Id };
    }
}
