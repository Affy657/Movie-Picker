using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.Passkeys;

public sealed class PasskeyRegistrationHandlerTests
{
    private readonly PasskeyTestKit _kit = new();

    private Task<PasskeyOptionsResponse> Start(string? password = null, bool recentlyAuthenticated = true) =>
        _kit.Registration().StartAsync(
            PasskeyTestKit.UserId,
            new StartPasskeyRegistrationRequest { CurrentPassword = password },
            recentlyAuthenticated);

    private Task<PasskeyResponse> Finish(string token, string credential = "new-cred|" + PasskeyTestKit.ICloudAaguid) =>
        _kit.Registration().FinishAsync(
            PasskeyTestKit.UserId,
            new FinishPasskeyCeremonyRequest { Token = token, Credential = credential },
            PasskeyTestKit.ChromeOnWindows,
            recentlyAuthenticated: false,
            openedByPasskey: false);

    [Fact]
    public async Task Start_RecentSignIn_GivesTheBrowserOptionsWithoutAPassword()
    {
        await _kit.AddUserAsync();

        var options = await Start();

        Assert.StartsWith("{\"create\":", options.Options, StringComparison.Ordinal);
        Assert.NotEmpty(options.Token);
        Assert.Equal("lea@example.com", _kit.Ceremony.LastRegistrant!.Email);
        Assert.Equal("Léa", _kit.Ceremony.LastRegistrant.DisplayName);
    }

    [Fact]
    public async Task Start_ExistingPasskeys_AreExcludedAndKeepTheirUserHandle()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        await Start();

        Assert.Equal(["cred-1"], _kit.Ceremony.LastExcluded);
        Assert.Equal(PasskeyTestKit.Handle, _kit.Ceremony.LastRegistrant!.UserHandle);
    }

    [Fact]
    public async Task Start_FirstPasskey_DrawsARandomUserHandle()
    {
        await _kit.AddUserAsync();

        await Start();
        var first = _kit.Ceremony.LastRegistrant!.UserHandle;
        await Start();

        Assert.True(first.Length >= 32);
        Assert.NotEqual(first, _kit.Ceremony.LastRegistrant!.UserHandle);
        Assert.DoesNotContain(PasskeyTestKit.UserId, first, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Start_StaleSignIn_AsksForThePassword()
    {
        await _kit.AddUserAsync();

        var ex = await Assert.ThrowsAsync<UnauthorizedException>(() => Start(recentlyAuthenticated: false));

        Assert.Equal(ErrorCodes.CurrentPasswordIncorrect, ex.Reason);
    }

    [Fact]
    public async Task Start_StaleSignInWithTheRightPassword_GoesThrough()
    {
        await _kit.AddUserAsync();

        var options = await Start(password: PasskeyTestKit.Password, recentlyAuthenticated: false);

        Assert.NotEmpty(options.Token);
    }

    [Fact]
    public async Task Start_StaleSignInWithoutPassword_AsksToSignInAgain()
    {
        await _kit.AddUserAsync(withPassword: false, passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => Start(recentlyAuthenticated: false));

        Assert.Equal(ErrorCodes.ReauthenticationRequired, ex.Reason);
    }

    [Fact]
    public async Task Start_TenPasskeys_IsRefused()
    {
        var passkeys = Enumerable.Range(0, PasskeyRules.MaxPerAccount)
            .Select(i => _kit.StoredPasskey($"pk{i}", $"cred-{i}"))
            .ToList();
        await _kit.AddUserAsync(passkeys: passkeys);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Start());

        Assert.Equal(ErrorCodes.PasskeyLimitReached, ex.Reason);
    }

    [Fact]
    public async Task Finish_StoresThePasskeyNamedAfterItsManagerAndTheBrowser()
    {
        await _kit.AddUserAsync();
        var options = await Start();

        var added = await Finish(options.Token);

        var user = await _kit.StoredUserAsync();
        var stored = Assert.Single(user.Passkeys);
        Assert.Equal(added.Id, stored.Id);
        Assert.Equal("new-cred", stored.CredentialId);
        Assert.Equal(PasskeyAuthenticator.ICloudKeychain, added.Authenticator);
        Assert.Equal("Chrome", added.Browser);
        Assert.Equal("Windows", added.OperatingSystem);
        Assert.Null(added.Name);
        Assert.Null(added.LastUsedAt);
        Assert.Equal(_kit.Clock.GetUtcNow(), added.CreatedAt);
        Assert.Equal(["internal", "hybrid"], stored.Transports);
        Assert.Equal(_kit.Ceremony.LastRegistrant!.UserHandle, user.PasskeyUserHandle);
        Assert.Equal(FakePasskeyCeremonyState, _kit.Ceremony.LastFinishedState);
        Assert.Equal([new SentSecurityAlert(PasskeyTestKit.UserId, SecurityAlert.PasskeyAdded, added.Id)], _kit.Alerts.Sent);
    }

    private const string FakePasskeyCeremonyState = FakePasskeyCeremony.RegistrationState;

    [Fact]
    public async Task Finish_TheSameTokenTwice_IsRefused()
    {
        await _kit.AddUserAsync();
        var options = await Start();
        await Finish(options.Token);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "other|" + PasskeyTestKit.ICloudAaguid));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
    }

    [Fact]
    public async Task Finish_AfterFiveMinutes_IsRefused()
    {
        await _kit.AddUserAsync();
        var options = await Start();
        _kit.Clock.Advance(TimeSpan.FromMinutes(5) + TimeSpan.FromSeconds(1));

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
    }

    [Fact]
    public async Task Finish_AnotherAccountsToken_IsRefused()
    {
        await _kit.AddUserAsync(id: "507f1f77bcf86cd799439022", email: "max@example.com");
        var options = await _kit.Registration().StartAsync(
            "507f1f77bcf86cd799439022",
            new StartPasskeyRegistrationRequest(),
            recentlyAuthenticated: true);
        await _kit.AddUserAsync();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
        Assert.Empty((await _kit.StoredUserAsync()).Passkeys);
    }

    [Fact]
    public async Task Finish_ASignInToken_IsRefused()
    {
        await _kit.AddUserAsync();
        var signIn = _kit.SignIn().Start();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(signIn.Token));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
    }

    [Fact]
    public async Task Finish_CredentialAlreadyOnAnAccount_IsRefused()
    {
        await _kit.AddUserAsync(
            id: "507f1f77bcf86cd799439022",
            email: "max@example.com",
            passkeys: [_kit.StoredPasskey(credentialId: "taken")]);
        await _kit.AddUserAsync();
        var options = await Start();

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Finish(options.Token, "taken|" + PasskeyTestKit.ICloudAaguid));

        Assert.Equal(ErrorCodes.PasskeyAlreadyRegistered, ex.Reason);
    }

    [Fact]
    public async Task Finish_RejectedByTheCeremony_StoresNothing()
    {
        await _kit.AddUserAsync();
        var options = await Start();

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "garbage"));

        Assert.Equal(ErrorCodes.PasskeyRejected, ex.Reason);
        Assert.Empty((await _kit.StoredUserAsync()).Passkeys);
    }

    [Fact]
    public async Task Finish_LimitReachedMeanwhile_IsRefused()
    {
        await _kit.AddUserAsync();
        var options = await Start();
        var user = await _kit.StoredUserAsync();
        await _kit.Users.UpdateAsync(user with
        {
            Passkeys = Enumerable.Range(0, PasskeyRules.MaxPerAccount).Select(i => _kit.StoredPasskey($"pk{i}", $"cred-{i}")).ToList(),
            PasskeyUserHandle = _kit.Ceremony.LastRegistrant!.UserHandle
        });

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyLimitReached, ex.Reason);
    }

    [Fact]
    public async Task Finish_UserHandleChangedMeanwhile_IsRefused()
    {
        await _kit.AddUserAsync();
        var options = await Start();
        var user = await _kit.StoredUserAsync();
        await _kit.Users.UpdateAsync(user with { PasskeyUserHandle = "someone-else" });

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
    }
}
