using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.Passkeys;

public sealed class PasskeySignInHandlerTests
{
    private readonly PasskeyTestKit _kit = new();

    private Task<PasskeySignInResponse> Finish(string token, string credential = "cred-1|" + PasskeyTestKit.Handle) =>
        _kit.SignIn().FinishAsync(new FinishPasskeyCeremonyRequest { Token = token, Credential = credential });

    [Fact]
    public void Start_GivesOptionsWithoutNamingAnAccount()
    {
        var options = _kit.SignIn().Start();

        Assert.Equal("{\"get\":true}", options.Options);
        Assert.NotEmpty(options.Token);
    }

    [Fact]
    public async Task Finish_KnownPasskey_SignsTheOwnerInAndRecordsTheUse()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(signCount: 4)]);
        var options = _kit.SignIn().Start();

        var result = await Finish(options.Token);

        Assert.Equal(PasskeyTestKit.UserId, result.UserId);
        Assert.Equal("Léa", result.DisplayName);
        Assert.Equal("pk1", result.PasskeyId);
        var stored = Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Equal(5u, stored.SignCount);
        Assert.Equal(_kit.Clock.GetUtcNow(), stored.LastUsedAt);
        Assert.Equal(FakePasskeyCeremony.AssertionState, _kit.Ceremony.LastFinishedState);
    }

    [Fact]
    public async Task Finish_WithTwoFactorOn_StillSignsIn()
    {
        var user = await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);
        await _kit.Users.UpdateAsync(user with
        {
            TwoFactor = new MoviePicker.Api.Domain.Entities.TwoFactorSettings { ProtectedSecret = "sealed", EnabledAt = _kit.Clock.GetUtcNow() }
        });
        var options = _kit.SignIn().Start();

        var result = await Finish(options.Token);

        Assert.Equal(PasskeyTestKit.UserId, result.UserId);
    }

    [Fact]
    public async Task Finish_SuspendedAccount_IsRefusedWithoutRecordingTheUse()
    {
        var user = await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(signCount: 4)]);
        await _kit.Users.UpdateAsync(user with { Suspension = new AccountSuspension(_kit.Clock.GetUtcNow(), ModerationRule.Impersonation) });
        var options = _kit.SignIn().Start();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.AccountSuspended, ex.Reason);
        Assert.Null(Assert.Single((await _kit.StoredUserAsync()).Passkeys).LastUsedAt);
    }

    [Fact]
    public async Task Finish_UnknownCredential_SaysThePasskeyBelongsToNoAccount()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);
        var options = _kit.SignIn().Start();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "removed|" + PasskeyTestKit.Handle));

        Assert.Equal(ErrorCodes.PasskeyUnknown, ex.Reason);
    }

    [Fact]
    public async Task Finish_UnreadableCredential_IsRejected()
    {
        var options = _kit.SignIn().Start();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "garbage"));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Fact]
    public async Task Finish_FailedSignature_LeavesThePasskeyUntouched()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(signCount: 4)]);
        var options = _kit.SignIn().Start();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "cred-1|" + PasskeyTestKit.Handle + "|bad"));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
        var stored = Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Equal(4u, stored.SignCount);
        Assert.Null(stored.LastUsedAt);
    }

    [Fact]
    public async Task Finish_UserHandleOfAnotherAccount_IsRejected()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);
        var options = _kit.SignIn().Start();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "cred-1|another-handle"));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
    }

    [Fact]
    public async Task Finish_ReplayedToken_IsRefused()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);
        var options = _kit.SignIn().Start();
        await Finish(options.Token);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
    }

    [Fact]
    public async Task Finish_TamperedToken_IsRefused()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish("not-a-token"));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
    }
}
