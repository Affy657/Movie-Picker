using System.Globalization;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Passkeys;

namespace MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;

public static class PasskeyNames
{
    public static string Of(Passkey passkey, CatalogLanguage language)
    {
        if (!string.IsNullOrWhiteSpace(passkey.Name))
            return passkey.Name;

        var labels = SecurityAlertEmailFactory.LabelsIn(language);
        return AuthenticatorName(passkey.Authenticator, labels) ?? (passkey.Browser, passkey.OperatingSystem) switch
        {
            ({ } browser, { } system) => Fill(labels.PasskeyOnSystem, browser, system),
            ({ } browser, null) => Fill(labels.PasskeyInBrowser, browser),
            _ => SecurityLabels.Passkey
        };
    }

    private static string? AuthenticatorName(PasskeyAuthenticator authenticator, SecurityLabels labels) => authenticator switch
    {
        PasskeyAuthenticator.ICloudKeychain => labels.ICloudKeychain,
        PasskeyAuthenticator.GooglePasswordManager => labels.GoogleManager,
        PasskeyAuthenticator.ChromeOnMac => labels.ChromeOnMac,
        PasskeyAuthenticator.MicrosoftPasswordManager => labels.MicrosoftManager,
        PasskeyAuthenticator.WindowsHello => "Windows Hello",
        PasskeyAuthenticator.OnePassword => "1Password",
        PasskeyAuthenticator.Bitwarden => "Bitwarden",
        PasskeyAuthenticator.Dashlane => "Dashlane",
        PasskeyAuthenticator.SamsungPass => "Samsung Pass",
        PasskeyAuthenticator.ProtonPass => "Proton Pass",
        PasskeyAuthenticator.KeePassXc => "KeePassXC",
        _ => null
    };

    private static string Fill(string format, params object[] parts) =>
        string.Format(CultureInfo.InvariantCulture, format, parts);
}
