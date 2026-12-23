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

        var english = language == CatalogLanguage.English;
        return AuthenticatorName(passkey.Authenticator, english) ?? (passkey.Browser, passkey.OperatingSystem) switch
        {
            ({ } browser, { } system) => Fill(
                english ? ServerCopy.English.SecurityAlert.PasskeyOnSystem : ServerCopy.SecurityEmail.PasskeyOnSystem, browser, system),
            ({ } browser, null) => Fill(
                english ? ServerCopy.English.SecurityAlert.PasskeyInBrowser : ServerCopy.SecurityEmail.PasskeyInBrowser, browser),
            _ => english ? ServerCopy.English.SecurityAlert.PlainPasskey : ServerCopy.SecurityEmail.PlainPasskey
        };
    }

    private static string? AuthenticatorName(PasskeyAuthenticator authenticator, bool english) => authenticator switch
    {
        PasskeyAuthenticator.ICloudKeychain =>
            english ? ServerCopy.English.SecurityAlert.ICloudKeychain : ServerCopy.SecurityEmail.ICloudKeychain,
        PasskeyAuthenticator.GooglePasswordManager =>
            english ? ServerCopy.English.SecurityAlert.GoogleManager : ServerCopy.SecurityEmail.GoogleManager,
        PasskeyAuthenticator.ChromeOnMac =>
            english ? ServerCopy.English.SecurityAlert.ChromeOnMac : ServerCopy.SecurityEmail.ChromeOnMac,
        PasskeyAuthenticator.MicrosoftPasswordManager =>
            english ? ServerCopy.English.SecurityAlert.MicrosoftManager : ServerCopy.SecurityEmail.MicrosoftManager,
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
