using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Passkeys;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using MoviePicker.Api.Tests.UseCases.Auth.Passkeys;
using Xunit;
using MsOptions = Microsoft.Extensions.Options.Options;

namespace MoviePicker.Api.Tests.UseCases.Auth.SecurityAlerts;

public sealed class SecurityAlertMailerTests
{
    private static readonly User Lea = new() { Id = "user-1", Email = "lea@example.com", Handle = "lea", DisplayName = "Léa" };
    private static readonly Passkey Named = new() { Id = "pk1", Name = "iPhone de Léa" };

    private readonly RecordingSharedQuota _quota = new();
    private readonly CapturingLogger<SecurityAlertMailer> _log = new();
    private readonly List<(EmailMessage Message, CancellationToken Token)> _sent = [];
    private Exception? _failure;
    private RequestOrigin _origin = new(PasskeyTestKit.ChromeOnWindows, CatalogLanguage.French);

    private SecurityAlertMailer Mailer()
    {
        var sender = new Mock<IEmailSender>();
        sender
            .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Returns<EmailMessage, CancellationToken>((message, token) =>
            {
                _sent.Add((message, token));
                return _failure is null ? Task.CompletedTask : Task.FromException(_failure);
            });
        var origin = new Mock<IRequestOriginAccessor>();
        origin.Setup(o => o.GetOrigin()).Returns(() => _origin);
        return new SecurityAlertMailer(
            sender.Object,
            origin.Object,
            _quota,
            MsOptions.Create(new MoviePickerOptions { PublicWebBaseUrl = "https://www.movie-picker.fr" }),
            new MovableClock(new DateTimeOffset(2026, 12, 22, 18, 40, 0, TimeSpan.Zero)),
            _log);
    }

    private async Task<EmailMessage> AlertAsync(SecurityAlert alert, Passkey? passkey = null)
    {
        await Mailer().SendAsync(Lea, alert, passkey);
        return Assert.Single(_sent).Message;
    }

    [Theory]
    [InlineData(SecurityAlert.PasswordChanged, "Votre mot de passe a été changé", "Chrome sur Windows", "/forgot-password")]
    [InlineData(SecurityAlert.TwoFactorDisabled, "Double authentification désactivée", "Chrome sur Windows", "/forgot-password")]
    [InlineData(SecurityAlert.PasskeyAdded, "Une passkey a été ajoutée", "iPhone de Léa", "/settings/securite")]
    [InlineData(SecurityAlert.PasskeyRemoved, "Une passkey a été supprimée", "iPhone de Léa", "/forgot-password")]
    public async Task French_SaysWhatChangedWhereAndWhen(SecurityAlert alert, string subject, string fact, string path)
    {
        var named = alert is SecurityAlert.PasskeyAdded or SecurityAlert.PasskeyRemoved ? Named : null;

        var message = await AlertAsync(alert, named);

        Assert.Equal("lea@example.com", message.ToEmail);
        Assert.Equal(subject, message.Subject);
        Assert.Equal(SecurityAlertEmailFactory.TagOf(alert), message.Tag);
        Assert.Contains("@lea", message.TextBody, StringComparison.Ordinal);
        Assert.Contains(fact, message.TextBody, StringComparison.Ordinal);
        Assert.Contains("22 décembre 2026 à 19:40", message.TextBody, StringComparison.Ordinal);
        Assert.Contains("https://www.movie-picker.fr" + path, message.TextBody, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(SecurityAlert.PasswordChanged, "Your password was changed")]
    [InlineData(SecurityAlert.TwoFactorDisabled, "Two-factor authentication is off")]
    [InlineData(SecurityAlert.PasskeyAdded, "A passkey was added")]
    [InlineData(SecurityAlert.PasskeyRemoved, "A passkey was deleted")]
    public async Task English_FollowsTheLanguageOfTheRequest(SecurityAlert alert, string subject)
    {
        _origin = new RequestOrigin(PasskeyTestKit.ChromeOnWindows, CatalogLanguage.English);

        var message = await AlertAsync(alert);

        Assert.Equal(subject, message.Subject);
        Assert.Contains("Chrome on Windows", message.TextBody, StringComparison.Ordinal);
        Assert.Contains("December 22, 2026 at 7:40 PM", message.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task UnknownDevice_SaysSo()
    {
        _origin = new RequestOrigin(null, CatalogLanguage.French);

        Assert.Contains("Appareil non reconnu", (await AlertAsync(SecurityAlert.PasswordChanged)).TextBody, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData(CatalogLanguage.French, "Votre adresse e-mail a changé")]
    [InlineData(CatalogLanguage.English, "Your email address has changed")]
    public async Task AddressChanged_GoesToTheFormerAddress_AndHidesTheNewOne(CatalogLanguage language, string subject)
    {
        _origin = new RequestOrigin(null, language);

        await Mailer().SendAddressChangedAsync(Lea, "lea.martin@exemple.fr");

        var message = Assert.Single(_sent).Message;
        Assert.Equal("lea@example.com", message.ToEmail);
        Assert.Equal(subject, message.Subject);
        Assert.Contains("l•••@exemple.fr", message.TextBody, StringComparison.Ordinal);
        Assert.Contains("contact@movie-picker.fr", message.TextBody, StringComparison.Ordinal);
        Assert.DoesNotContain("lea.martin", message.TextBody + message.HtmlBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task EachKindOfAlert_HasItsOwnDailyCap()
    {
        await Mailer().SendAsync(Lea, SecurityAlert.PasskeyAdded, Named);
        await Mailer().SendAsync(Lea, SecurityAlert.PasswordChanged);

        Assert.Equal(2, _quota.Calls.Select(call => call.Scope).Distinct().Count());
        Assert.All(_quota.Calls, call => Assert.Equal((Lea.Id, SecurityAlertMailer.MaxPerAccountPerDay), (call.Subject, call.Limit)));
    }

    [Fact]
    public async Task OverTheCap_SendsNothing()
    {
        _quota.Allows = false;

        await Mailer().SendAsync(Lea, SecurityAlert.PasswordChanged);

        Assert.Empty(_sent);
        Assert.Contains("daily cap", Assert.Single(_log.Entries).Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task AccountWithoutAddress_SendsNothing()
    {
        await Mailer().SendAsync(Lea with { Email = string.Empty }, SecurityAlert.PasswordChanged);

        Assert.Empty(_sent);
        Assert.Empty(_quota.Calls);
    }

    [Fact]
    public async Task AFailedDelivery_IsLoggedWithoutTheAddress_AndDoesNotUndoTheChange()
    {
        _failure = new EmailDeliveryException("provider down", 500);

        await Mailer().SendAsync(Lea, SecurityAlert.PasswordChanged);

        var entry = Assert.Single(_log.Entries);
        Assert.Contains("not delivered", entry.Message, StringComparison.Ordinal);
        Assert.DoesNotContain("@", entry.Message, StringComparison.Ordinal);
    }

    [Fact]
    public async Task ADroppedConnection_DoesNotCancelTheEmail()
    {
        using var request = new CancellationTokenSource();

        await Mailer().SendAsync(Lea, SecurityAlert.PasswordChanged, ct: request.Token);

        Assert.False(Assert.Single(_sent).Token.CanBeCanceled);
    }

    [Theory]
    [InlineData(PasskeyAuthenticator.ICloudKeychain, CatalogLanguage.French, "Trousseau iCloud")]
    [InlineData(PasskeyAuthenticator.ICloudKeychain, CatalogLanguage.English, "iCloud Keychain")]
    [InlineData(PasskeyAuthenticator.GooglePasswordManager, CatalogLanguage.French, "Gestionnaire de mots de passe Google")]
    [InlineData(PasskeyAuthenticator.GooglePasswordManager, CatalogLanguage.English, "Google Password Manager")]
    [InlineData(PasskeyAuthenticator.ChromeOnMac, CatalogLanguage.French, "Chrome sur Mac")]
    [InlineData(PasskeyAuthenticator.ChromeOnMac, CatalogLanguage.English, "Chrome on Mac")]
    [InlineData(PasskeyAuthenticator.MicrosoftPasswordManager, CatalogLanguage.French, "Gestionnaire de mots de passe Microsoft")]
    [InlineData(PasskeyAuthenticator.MicrosoftPasswordManager, CatalogLanguage.English, "Microsoft Password Manager")]
    [InlineData(PasskeyAuthenticator.WindowsHello, CatalogLanguage.French, "Windows Hello")]
    [InlineData(PasskeyAuthenticator.OnePassword, CatalogLanguage.French, "1Password")]
    [InlineData(PasskeyAuthenticator.Bitwarden, CatalogLanguage.French, "Bitwarden")]
    [InlineData(PasskeyAuthenticator.Dashlane, CatalogLanguage.French, "Dashlane")]
    [InlineData(PasskeyAuthenticator.SamsungPass, CatalogLanguage.French, "Samsung Pass")]
    [InlineData(PasskeyAuthenticator.ProtonPass, CatalogLanguage.French, "Proton Pass")]
    [InlineData(PasskeyAuthenticator.KeePassXc, CatalogLanguage.French, "KeePassXC")]
    [InlineData(PasskeyAuthenticator.Unknown, CatalogLanguage.French, "Passkey Firefox sur Linux")]
    [InlineData(PasskeyAuthenticator.Unknown, CatalogLanguage.English, "Firefox passkey on Linux")]
    public void PasskeyNames_MatchTheSettingsPage(PasskeyAuthenticator authenticator, CatalogLanguage language, string expected) =>
        Assert.Equal(
            expected,
            PasskeyNames.Of(new Passkey { Authenticator = authenticator, Browser = "Firefox", OperatingSystem = "Linux" }, language));

    [Theory]
    [InlineData("Firefox", CatalogLanguage.French, "Passkey Firefox")]
    [InlineData("Firefox", CatalogLanguage.English, "Firefox passkey")]
    [InlineData(null, CatalogLanguage.French, "Passkey")]
    [InlineData(null, CatalogLanguage.English, "Passkey")]
    public void PasskeyNames_WithoutASystem_StayReadable(string? browser, CatalogLanguage language, string expected) =>
        Assert.Equal(expected, PasskeyNames.Of(new Passkey { Browser = browser }, language));
}
