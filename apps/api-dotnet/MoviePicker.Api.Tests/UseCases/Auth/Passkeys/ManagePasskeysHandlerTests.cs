using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.Passkeys;

public sealed class ManagePasskeysHandlerTests
{
    private readonly PasskeyTestKit _kit = new();

    [Fact]
    public async Task List_NewestFirst()
    {
        var older = _kit.StoredPasskey("old", "cred-old") with { CreatedAt = _kit.Clock.GetUtcNow().AddDays(-9) };
        var newer = _kit.StoredPasskey("new", "cred-new") with
        {
            CreatedAt = _kit.Clock.GetUtcNow().AddDays(-1),
            Name = "Mon Mac",
            LastUsedAt = _kit.Clock.GetUtcNow().AddHours(-2)
        };
        await _kit.AddUserAsync(passkeys: [older, newer]);

        var list = await _kit.Manage().ListAsync(PasskeyTestKit.UserId);

        Assert.Equal(["new", "old"], list.Items.Select(p => p.Id));
        Assert.Equal("Mon Mac", list.Items[0].Name);
        Assert.Equal(PasskeyAuthenticator.ICloudKeychain, list.Items[0].Authenticator);
        Assert.Equal(_kit.Clock.GetUtcNow().AddHours(-2), list.Items[0].LastUsedAt);
    }

    [Fact]
    public async Task List_NoPasskey_IsEmpty()
    {
        await _kit.AddUserAsync();

        Assert.Empty((await _kit.Manage().ListAsync(PasskeyTestKit.UserId)).Items);
    }

    [Fact]
    public async Task Rename_CleansTheName()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var renamed = await _kit.Manage().RenameAsync(PasskeyTestKit.UserId, "pk1", "  Mon   iPhone ");

        Assert.Equal("Mon iPhone", renamed.Name);
        Assert.Equal("Mon iPhone", Assert.Single((await _kit.StoredUserAsync()).Passkeys).Name);
    }

    [Fact]
    public async Task Rename_BlankName_IsRefused()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _kit.Manage().RenameAsync(PasskeyTestKit.UserId, "pk1", "   "));

        Assert.Equal(ErrorCodes.PasskeyNameInvalid, ex.Reason);
    }

    [Fact]
    public async Task Rename_UnknownPasskey_IsNotFound()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => _kit.Manage().RenameAsync(PasskeyTestKit.UserId, "nope", "Mac"));

        Assert.Equal(ErrorCodes.PasskeyNotFound, ex.Reason);
    }

    [Fact]
    public async Task Delete_WithAPassword_RemovesTheLastPasskey()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true);

        Assert.Empty((await _kit.StoredUserAsync()).Passkeys);
        Assert.Equal([new SentSecurityAlert(PasskeyTestKit.UserId, SecurityAlert.PasskeyRemoved, "pk1")], _kit.Alerts.Sent);
    }

    [Fact]
    public async Task Delete_WithAPasswordOnAStaleSignIn_AsksToSignInAgain()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: false));

        Assert.Equal(ErrorCodes.ReauthenticationRequired, ex.Reason);
        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Empty(_kit.Alerts.Sent);
    }

    [Fact]
    public async Task Delete_OnlyWayIn_IsRefused()
    {
        await _kit.AddUserAsync(withPassword: false, passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true));

        Assert.Equal(ErrorCodes.LastLoginMethod, ex.Reason);
        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
    }

    [Fact]
    public async Task Delete_PasswordlessOnAStaleSignIn_AsksToSignInAgain()
    {
        await _kit.AddUserAsync(withPassword: false, passkeys: [_kit.StoredPasskey(), _kit.StoredPasskey("pk2", "cred-2")]);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: false));

        Assert.Equal(ErrorCodes.ReauthenticationRequired, ex.Reason);
    }

    [Fact]
    public async Task Delete_PasswordlessOnARecentSignIn_KeepsTheOtherPasskey()
    {
        await _kit.AddUserAsync(withPassword: false, passkeys: [_kit.StoredPasskey(), _kit.StoredPasskey("pk2", "cred-2")]);

        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true);

        Assert.Equal("pk2", Assert.Single((await _kit.StoredUserAsync()).Passkeys).Id);
    }

    [Fact]
    public async Task Delete_UnknownPasskey_IsNotFound()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "nope", recentlyAuthenticated: true));

        Assert.Equal(ErrorCodes.PasskeyNotFound, ex.Reason);
    }

    [Fact]
    public async Task SnoozePrompt_HidesItForThirtyDays()
    {
        await _kit.AddUserAsync();

        await _kit.Manage().SnoozePromptAsync(PasskeyTestKit.UserId);

        User user = await _kit.StoredUserAsync();
        Assert.Equal(_kit.Clock.GetUtcNow().AddDays(30), user.PasskeyPromptSnoozedUntil);
        Assert.False(PasskeyRules.IsPromptDue(user, _kit.Clock.GetUtcNow()));
    }
}
