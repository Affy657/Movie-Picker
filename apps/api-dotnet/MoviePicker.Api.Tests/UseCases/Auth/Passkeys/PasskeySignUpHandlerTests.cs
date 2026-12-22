using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.Passkeys;

public sealed class PasskeySignUpHandlerTests
{
    private readonly PasskeyTestKit _kit = new();

    private Task<PasskeyOptionsResponse> Start(string email = "nina@example.com", string displayName = "  Nina  ") =>
        _kit.SignUp().StartAsync(new StartPasskeySignUpRequest { Email = email, DisplayName = displayName });

    private Task<RegisterResponse> Finish(string token, string credential = "nina-cred|" + PasskeyTestKit.ICloudAaguid) =>
        _kit.SignUp().FinishAsync(
            new FinishPasskeyCeremonyRequest { Token = token, Credential = credential, Locale = "en" },
            PasskeyTestKit.ChromeOnWindows);

    [Fact]
    public async Task Start_ValidDetails_GivesOptionsForTheNewAccount()
    {
        var options = await Start();

        Assert.NotEmpty(options.Token);
        Assert.Equal("nina@example.com", _kit.Ceremony.LastRegistrant!.Email);
        Assert.Equal("Nina", _kit.Ceremony.LastRegistrant.DisplayName);
        Assert.Empty(_kit.Ceremony.LastExcluded);
        Assert.Null(await _kit.Users.GetByEmailAsync("nina@example.com"));
    }

    [Fact]
    public async Task Start_EmailTaken_AnswersLikeAClassicSignUp()
    {
        await _kit.AddUserAsync(email: "nina@example.com");

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Start());

        Assert.Equal(ErrorCodes.EmailTaken, ex.Reason);
    }

    [Fact]
    public async Task Start_BlankDisplayName_IsRefused()
    {
        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Start(displayName: "   "));

        Assert.NotNull(ex.Reason);
    }

    [Fact]
    public async Task Start_InvalidEmail_IsRefused()
    {
        await Assert.ThrowsAsync<BadRequestException>(() => Start(email: "nina"));
    }

    [Fact]
    public async Task Finish_CreatesAPasswordlessAccountWithItsPasskeyAndSendsTheConfirmation()
    {
        var options = await Start();

        var result = await Finish(options.Token);

        var user = (await _kit.Users.GetByEmailAsync("nina@example.com"))!;
        Assert.Equal(user.Id, result.UserId);
        Assert.Equal("Nina", result.DisplayName);
        Assert.Equal(string.Empty, user.PasswordHash);
        Assert.Null(user.EmailVerifiedAt);
        Assert.False(string.IsNullOrEmpty(user.Handle));
        Assert.Equal(_kit.Ceremony.LastRegistrant!.UserHandle, user.PasskeyUserHandle);
        var passkey = Assert.Single(user.Passkeys);
        Assert.Equal("nina-cred", passkey.CredentialId);
        Assert.Equal(PasskeyAuthenticator.ICloudKeychain, passkey.Authenticator);
        Assert.Equal("Chrome", passkey.Browser);
        _kit.Mailer.Verify(m => m.SendAsync(It.Is<User>(u => u.Id == user.Id), "en", It.IsAny<CancellationToken>()), Times.Once);
        _kit.AdminAlerts.Verify(a => a.AccountCreatedAsync(It.Is<User>(u => u.Id == user.Id), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Finish_MailerDown_StillOpensTheAccount()
    {
        _kit.Mailer.Setup(m => m.SendAsync(It.IsAny<User>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("smtp down"));
        var options = await Start();

        var result = await Finish(options.Token);

        Assert.NotNull(await _kit.Users.GetByIdAsync(result.UserId));
    }

    [Fact]
    public async Task Finish_PasskeyRejected_CreatesNoAccount()
    {
        var options = await Start();

        await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token, "garbage"));

        Assert.Null(await _kit.Users.GetByEmailAsync("nina@example.com"));
        _kit.AdminAlerts.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Finish_EmailTakenMeanwhile_CreatesNoSecondAccount()
    {
        var options = await Start();
        await _kit.AddUserAsync(email: "nina@example.com");

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.EmailTaken, ex.Reason);
    }

    [Fact]
    public async Task Finish_CredentialAlreadyOnAnAccount_IsRefused()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(credentialId: "nina-cred")]);
        var options = await Start();

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyAlreadyRegistered, ex.Reason);
    }

    [Fact]
    public async Task Finish_RegistrationTokenOfAnAccount_IsRefused()
    {
        await _kit.AddUserAsync();
        var options = await _kit.Registration().StartAsync(
            PasskeyTestKit.UserId,
            new StartPasskeyRegistrationRequest(),
            recentlyAuthenticated: true);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() => Finish(options.Token));

        Assert.Equal(ErrorCodes.PasskeyCeremonyExpired, ex.Reason);
    }
}
