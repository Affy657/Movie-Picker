using Microsoft.Extensions.Logging;
using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.Passkeys;

public sealed class AdminPasskeyChangesTests
{
    private readonly PasskeyTestKit _kit = new();

    private readonly List<EmailMessage> _sent = [];

    public AdminPasskeyChangesTests()
    {
        _kit.AdminIds.Add(PasskeyTestKit.UserId);
        _kit.Email
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Callback<EmailMessage, CancellationToken>((message, _) => _sent.Add(message))
            .Returns(Task.CompletedTask);
    }

    private Task<PasskeyOptionsResponse> StartAsync(bool recentlyAuthenticated, bool openedByPasskey) =>
        _kit.Registration().StartAsync(
            PasskeyTestKit.UserId,
            new StartPasskeyRegistrationRequest { CurrentPassword = PasskeyTestKit.Password },
            recentlyAuthenticated,
            openedByPasskey);

    private Task<PasskeyResponse> FinishAsync(string token, bool recentlyAuthenticated = true, bool openedByPasskey = true) =>
        _kit.Registration().FinishAsync(
            PasskeyTestKit.UserId,
            new FinishPasskeyCeremonyRequest { Token = token, Credential = "new-cred|" + PasskeyTestKit.ICloudAaguid },
            PasskeyTestKit.ChromeOnWindows,
            recentlyAuthenticated,
            openedByPasskey);

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task AnAdministratorWithAPasskey_CannotAddAnotherFromASessionOpenedOtherwise(bool recentlyAuthenticated)
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(recentlyAuthenticated, openedByPasskey: false));

        Assert.Equal(ErrorCodes.AdminPasskeyChangeRequiresPasskey, ex.Reason);
        Assert.Null(_kit.Ceremony.LastRegistrant);
    }

    [Fact]
    public async Task AnAdministratorWithAPasskey_SignedInByPasskeyLongAgo_IsAskedToSignInAgainEvenWithThePassword()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => StartAsync(recentlyAuthenticated: false, openedByPasskey: true));

        Assert.Equal(ErrorCodes.ReauthenticationRequired, ex.Reason);
    }

    [Fact]
    public async Task AnAdministratorWithAPasskey_AddsAnotherFromARecentPasskeySession_JournaledAndAnnouncedByEmail()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: true);
        var added = await FinishAsync(options.Token);

        Assert.Equal(2, (await _kit.StoredUserAsync()).Passkeys.Count);
        var entry = Assert.Single(await _kit.Audit.ListOldestFirstAsync());
        Assert.Equal(AdminActionNames.PasskeyAdded, entry.Action);
        Assert.Equal(PasskeyTestKit.UserId, entry.ActorUserId);
        Assert.Equal(added.Id, entry.Reason);
        var email = Assert.Single(_sent);
        Assert.Equal("lea@example.com", email.ToEmail);
        Assert.Equal("Passkey ajoutée à votre compte administrateur", email.Subject);
        Assert.Contains("https://www.movie-picker.fr/settings/securite", email.TextBody, StringComparison.Ordinal);
        Assert.Empty(_kit.Alerts.Sent);
    }

    [Fact]
    public async Task AnAdministratorWithoutPasskey_EnrolsTheFirstAsBefore_JournaledAndAnnounced()
    {
        await _kit.AddUserAsync();

        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: false);
        await FinishAsync(options.Token, openedByPasskey: false);

        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Equal(AdminActionNames.PasskeyAdded, Assert.Single(await _kit.Audit.ListOldestFirstAsync()).Action);
        Assert.Single(_sent);
    }

    [Fact]
    public async Task AMember_ChangesPasskeysWithoutJournalNorAdministratorEmail()
    {
        _kit.AdminIds.Clear();
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: false);
        await FinishAsync(options.Token, recentlyAuthenticated: false, openedByPasskey: false);
        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: false);

        Assert.Empty(await _kit.Audit.ListOldestFirstAsync());
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task AnAdministrator_CannotRemoveAPasskeyFromASessionOpenedOtherwise()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(), _kit.StoredPasskey("pk2", "cred-2")]);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: false));

        Assert.Equal(ErrorCodes.AdminPasskeyChangeRequiresPasskey, ex.Reason);
        Assert.Equal(2, (await _kit.StoredUserAsync()).Passkeys.Count);
    }

    [Fact]
    public async Task AnAdministrator_RemovesAPasskeyFromARecentPasskeySession_JournaledAndAnnounced()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(), _kit.StoredPasskey("pk2", "cred-2")]);

        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: true);

        Assert.Equal("pk2", Assert.Single((await _kit.StoredUserAsync()).Passkeys).Id);
        var entry = Assert.Single(await _kit.Audit.ListOldestFirstAsync());
        Assert.Equal(AdminActionNames.PasskeyRemoved, entry.Action);
        Assert.Equal("pk1", entry.Reason);
        Assert.Equal("Passkey supprimée de votre compte administrateur", Assert.Single(_sent).Subject);
    }

    [Fact]
    public async Task APasswordSessionThatStartedBeforeTheFirstPasskey_CannotFinishOnceTheAdministratorHasOne()
    {
        await _kit.AddUserAsync(userHandle: PasskeyTestKit.Handle);
        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: false);
        var admin = await _kit.StoredUserAsync();
        await _kit.Users.UpdateAsync(admin with { Passkeys = [_kit.StoredPasskey()] });

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => FinishAsync(options.Token, openedByPasskey: false));

        Assert.Equal(ErrorCodes.AdminPasskeyChangeRequiresPasskey, ex.Reason);
        Assert.Equal("pk1", Assert.Single((await _kit.StoredUserAsync()).Passkeys).Id);
        Assert.Empty(await _kit.Audit.ListOldestFirstAsync());
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task APasskeySessionThatIsNoLongerRecentAtTheEndOfTheCeremony_IsAskedToSignInAgain()
    {
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);
        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: true);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => FinishAsync(options.Token, recentlyAuthenticated: false));

        Assert.Equal(ErrorCodes.ReauthenticationRequired, ex.Reason);
        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
    }

    private Task<User> AdministratorWithTwoPasskeysAsync() =>
        _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(), _kit.StoredPasskey("pk2", "cred-2")]);

    [Fact]
    public async Task TheAlert_IsSentWithoutTheRequestToken_SoADroppedConnectionDoesNotCancelIt()
    {
        var sentWith = new List<CancellationToken>();
        _kit.Email
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Callback<EmailMessage, CancellationToken>((_, token) => sentWith.Add(token))
            .Returns(Task.CompletedTask);
        await AdministratorWithTwoPasskeysAsync();
        using var request = new CancellationTokenSource();

        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: true, request.Token);

        Assert.False(Assert.Single(sentWith).CanBeCanceled);
    }

    public static TheoryData<string> AlertFailures => ["delivery", "timeout", "unexpected"];

    private static Exception AlertFailure(string kind) => kind switch
    {
        "delivery" => new EmailDeliveryException("down", 503),
        "timeout" => new TaskCanceledException("sender timed out"),
        _ => new InvalidOperationException("sender misconfigured")
    };

    [Theory]
    [MemberData(nameof(AlertFailures))]
    public async Task AnAlertThatFails_IsLoggedAsAWarning_AndDoesNotUndoTheChange(string kind)
    {
        _kit.Email
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(AlertFailure(kind));
        await AdministratorWithTwoPasskeysAsync();

        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: true);

        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Single(await _kit.Audit.ListOldestFirstAsync());
        Assert.Contains(_kit.AdminPasskeysLog.Entries, entry => entry.Level == LogLevel.Warning);
    }

    [Fact]
    public async Task ACancellationOnceTheRequestIsAbandoned_IsNotSwallowed()
    {
        await AdministratorWithTwoPasskeysAsync();
        using var request = new CancellationTokenSource();
        _kit.Email
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Callback(() => request.Cancel())
            .ThrowsAsync(new OperationCanceledException());

        await Assert.ThrowsAsync<OperationCanceledException>(() =>
            _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: true, request.Token));

        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.DoesNotContain(_kit.AdminPasskeysLog.Entries, entry => entry.Level == LogLevel.Warning);
    }
}
