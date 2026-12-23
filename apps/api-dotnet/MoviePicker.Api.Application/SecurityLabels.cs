namespace MoviePicker.Api.Application;

public sealed record SecurityLabels(
    string Device,
    string PasskeyOnSystem,
    string PasskeyInBrowser,
    string ICloudKeychain,
    string GoogleManager,
    string ChromeOnMac,
    string MicrosoftManager)
{
    public const string Passkey = "Passkey";
    public const string Date = "Date";
}
