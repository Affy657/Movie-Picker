using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.UseCases.Auth.Passkeys;
using Moq;
using Xunit;
using MsOptions = Microsoft.Extensions.Options.Options;

namespace MoviePicker.Api.Tests.UseCases.Auth.EmailVerification;

public sealed class EmailChangeHandlerTests
{
    private const string NewAddress = "lea.martin@example.com";

    private readonly PasskeyTestKit _kit = new();
    private readonly InMemoryEmailVerificationTokenRepository _tokens = new();
    private readonly RecordingSharedQuota _quota = new();
    private readonly List<EmailMessage> _sent = [];
    private bool _deliveryFails;

    private EmailChangeHandler Handler()
    {
        var sender = new Mock<IEmailSender>();
        sender
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Returns<EmailMessage, CancellationToken>((message, _) =>
            {
                if (_deliveryFails)
                    throw new EmailDeliveryException("provider down", 500);
                _sent.Add(message);
                return Task.CompletedTask;
            });
        var mailer = new EmailVerificationMailer(
            _tokens,
            sender.Object,
            MsOptions.Create(new MoviePickerOptions { PublicWebBaseUrl = "https://www.movie-picker.fr" }),
            _quota,
            _kit.Clock,
            NullLogger<EmailVerificationMailer>.Instance);
        return new EmailChangeHandler(
            _kit.Users, _tokens, _kit.Hasher.Object, mailer, _kit.AdminPasskeys(), _quota, _kit.Clock, NullLogger<EmailChangeHandler>.Instance);
    }

    private Task Ask(
        string newAddress = NewAddress,
        string? password = PasskeyTestKit.Password,
        bool recentlyAuthenticated = false,
        bool openedByPasskey = false,
        string locale = "fr") =>
        Handler().RequestAsync(
            PasskeyTestKit.UserId,
            new EmailChangeRequest { NewEmail = newAddress, CurrentPassword = password, Locale = locale },
            recentlyAuthenticated,
            openedByPasskey);

    private Task Resend() => Handler().ResendAsync(PasskeyTestKit.UserId, new EmailVerificationRequest { Locale = "fr" });

    [Fact]
    public async Task Request_SendsTheLinkToTheNewAddress_AndKeepsTheCurrentOneUntilThen()
    {
        await _kit.AddUserAsync();

        await Ask(" Lea.Martin@Example.com ");

        var user = await _kit.StoredUserAsync();
        Assert.Equal("lea@example.com", user.Email);
        Assert.Equal(NewAddress, user.PendingEmail);
        var message = Assert.Single(_sent);
        Assert.Equal(NewAddress, message.ToEmail);
        Assert.Equal("Confirmez votre nouvelle adresse", message.Subject);
        Assert.Contains("@" + user.Handle, message.TextBody, StringComparison.Ordinal);
        Assert.Contains("/verify-email?token=", message.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Request_StoresTheNewAddressOnTheAccountOnly()
    {
        await _kit.AddUserAsync();

        await Ask();

        var token = await _tokens.GetLatestForUserAsync(PasskeyTestKit.UserId);
        Assert.NotNull(token!.NewAddressHash);
        Assert.DoesNotContain(NewAddress, token.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.NotEqual(PasswordResetTokenFactory.Hash(NewAddress), token.NewAddressHash);
    }

    [Fact]
    public async Task Request_InEnglish_WritesInEnglish()
    {
        await _kit.AddUserAsync();

        await Ask(locale: "en");

        Assert.Equal("Confirm your new address", Assert.Single(_sent).Subject);
    }

    [Fact]
    public async Task Request_WrongPassword_IsRefusedEvenOnARecentSignIn()
    {
        await _kit.AddUserAsync();

        var refused = await Assert.ThrowsAsync<UnauthorizedException>(() => Ask(password: "wrong", recentlyAuthenticated: true));

        Assert.Equal(ErrorCodes.CurrentPasswordIncorrect, refused.Reason);
        Assert.Empty(_sent);
        Assert.Null((await _kit.StoredUserAsync()).PendingEmail);
    }

    [Fact]
    public async Task Request_WithoutPassword_NeedsARecentSignIn()
    {
        await _kit.AddUserAsync(withPassword: false, passkeys: [_kit.StoredPasskey()]);

        var refused = await Assert.ThrowsAsync<ForbiddenException>(() => Ask(password: null));
        Assert.Equal(ErrorCodes.ReauthenticationRequired, refused.Reason);

        await Ask(password: null, recentlyAuthenticated: true);
        Assert.Single(_sent);
    }

    [Fact]
    public async Task Request_OnAnAdministratorAccount_NeedsThePasskeySession()
    {
        _kit.AdminIds.Add(PasskeyTestKit.UserId);
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        await Assert.ThrowsAsync<ForbiddenException>(() => Ask(recentlyAuthenticated: true));

        Assert.Empty(_sent);
    }

    [Theory]
    [InlineData("LEA@example.com", ErrorCodes.EmailUnchanged)]
    [InlineData("lea@nowhere", ErrorCodes.EmailInvalid)]
    public async Task Request_UselessAddress_IsRefused(string address, string reason)
    {
        await _kit.AddUserAsync();

        var refused = await Assert.ThrowsAsync<BadRequestException>(() => Ask(address));

        Assert.Equal(reason, refused.Reason);
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Request_AddressOfAnotherAccount_IsRefused()
    {
        await _kit.AddUserAsync();
        await _kit.AddUserAsync(id: "507f1f77bcf86cd799439012", email: NewAddress);

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Ask());

        Assert.Equal(ErrorCodes.EmailTaken, refused.Reason);
    }

    [Fact]
    public async Task Request_TypoCorrectedRightAway_SendsToTheRightAddressWithoutWaiting()
    {
        await _kit.AddUserAsync();
        await Ask("lea.martn@example.com");

        await Ask();

        Assert.Equal(["lea.martn@example.com", NewAddress], _sent.ConvertAll(message => message.ToEmail));
        Assert.Equal(NewAddress, (await _kit.StoredUserAsync()).PendingEmail);
    }

    [Fact]
    public async Task Request_EmailNotDelivered_LeavesNothingWaiting()
    {
        await _kit.AddUserAsync();
        _deliveryFails = true;

        var refused = await Assert.ThrowsAsync<ServiceUnavailableException>(() => Ask());

        Assert.Equal(ErrorCodes.EmailNotDelivered, refused.Reason);
        Assert.Null((await _kit.StoredUserAsync()).PendingEmail);
    }

    [Fact]
    public async Task Request_TooManyInADay_IsRefused()
    {
        await _kit.AddUserAsync();
        _quota.Allows = false;

        var refused = await Assert.ThrowsAsync<TooManyRequestsException>(() => Ask());

        Assert.Equal(ErrorCodes.EmailConfirmationDailyLimit, refused.Reason);
        Assert.Equal(EmailChangeHandler.QuotaScope, Assert.Single(_quota.Calls).Scope);
        Assert.Null((await _kit.StoredUserAsync()).PendingEmail);
    }

    [Fact]
    public async Task Resend_WithinTheMinute_SaysItWasJustSent_ThenGoesThrough()
    {
        await _kit.AddUserAsync();
        await Ask();

        var refused = await Assert.ThrowsAsync<TooManyRequestsException>(Resend);
        Assert.Equal(ErrorCodes.EmailConfirmationJustSent, refused.Reason);

        _kit.Clock.Advance(TimeSpan.FromMinutes(2));
        await Resend();
        Assert.Equal([NewAddress, NewAddress], _sent.ConvertAll(message => message.ToEmail));
    }

    [Fact]
    public async Task Resend_NothingWaiting_IsNotFound()
    {
        await _kit.AddUserAsync();

        var refused = await Assert.ThrowsAsync<NotFoundException>(Resend);

        Assert.Equal(ErrorCodes.EmailChangeNotFound, refused.Reason);
    }

    [Fact]
    public async Task Cancel_ForgetsTheNewAddress_AndCanBeRepeated()
    {
        await _kit.AddUserAsync();
        await Ask();

        await Handler().CancelAsync(PasskeyTestKit.UserId);
        await Handler().CancelAsync(PasskeyTestKit.UserId);

        Assert.Null((await _kit.StoredUserAsync()).PendingEmail);
    }
}
