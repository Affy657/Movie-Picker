using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Domain.Admin;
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

    private Task<PasskeyResponse> FinishAsync(string token) =>
        _kit.Registration().FinishAsync(
            PasskeyTestKit.UserId,
            new FinishPasskeyCeremonyRequest { Token = token, Credential = "new-cred|" + PasskeyTestKit.ICloudAaguid },
            PasskeyTestKit.ChromeOnWindows);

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
        Assert.Equal(ServerCopy.AdminPasskeyEmail.AddedSubject, email.Subject);
        Assert.Contains("https://www.movie-picker.fr/settings/securite", email.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AnAdministratorWithoutPasskey_EnrolsTheFirstAsBefore_JournaledAndAnnounced()
    {
        await _kit.AddUserAsync();

        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: false);
        await FinishAsync(options.Token);

        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Equal(AdminActionNames.PasskeyAdded, Assert.Single(await _kit.Audit.ListOldestFirstAsync()).Action);
        Assert.Single(_sent);
    }

    [Fact]
    public async Task AMember_ChangesPasskeysWithoutJournalNorEmail()
    {
        _kit.AdminIds.Clear();
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey()]);

        var options = await StartAsync(recentlyAuthenticated: true, openedByPasskey: false);
        await FinishAsync(options.Token);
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
        Assert.Equal(ServerCopy.AdminPasskeyEmail.RemovedSubject, Assert.Single(_sent).Subject);
    }

    [Fact]
    public async Task AnUndeliveredAlert_DoesNotUndoTheChange()
    {
        _kit.Email
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new EmailDeliveryException("down", 503));
        await _kit.AddUserAsync(passkeys: [_kit.StoredPasskey(), _kit.StoredPasskey("pk2", "cred-2")]);

        await _kit.Manage().DeleteAsync(PasskeyTestKit.UserId, "pk1", recentlyAuthenticated: true, openedByPasskey: true);

        Assert.Single((await _kit.StoredUserAsync()).Passkeys);
        Assert.Single(await _kit.Audit.ListOldestFirstAsync());
    }
}
