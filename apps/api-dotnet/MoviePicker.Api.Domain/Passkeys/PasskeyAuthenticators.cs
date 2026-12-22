namespace MoviePicker.Api.Domain.Passkeys;

public enum PasskeyAuthenticator
{
    Unknown,
    ICloudKeychain,
    GooglePasswordManager,
    ChromeOnMac,
    WindowsHello,
    MicrosoftPasswordManager,
    OnePassword,
    Bitwarden,
    Dashlane,
    SamsungPass,
    ProtonPass,
    KeePassXc
}

public static class PasskeyAuthenticators
{
    private static readonly Dictionary<Guid, PasskeyAuthenticator> ByAaguid = new()
    {
        [Guid.Parse("fbfc3007-154e-4ecc-8c0b-6e020557d7bd")] = PasskeyAuthenticator.ICloudKeychain,
        [Guid.Parse("dd4ec289-e01d-41c9-bb89-70fa845d4bf2")] = PasskeyAuthenticator.ICloudKeychain,
        [Guid.Parse("ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4")] = PasskeyAuthenticator.GooglePasswordManager,
        [Guid.Parse("adce0002-35bc-c60a-648b-0b25f1f05503")] = PasskeyAuthenticator.ChromeOnMac,
        [Guid.Parse("08987058-cadc-4b81-b6e1-30de50dcbe96")] = PasskeyAuthenticator.WindowsHello,
        [Guid.Parse("9ddd1817-af5a-4672-a2b9-3e3dd95000a9")] = PasskeyAuthenticator.WindowsHello,
        [Guid.Parse("6028b017-b1d4-4c02-b4b3-afcdafc96bb2")] = PasskeyAuthenticator.WindowsHello,
        [Guid.Parse("771b48fd-d3d4-4f74-9232-fc157ab0507a")] = PasskeyAuthenticator.MicrosoftPasswordManager,
        [Guid.Parse("bada5566-a7aa-401f-bd96-45619a55120d")] = PasskeyAuthenticator.OnePassword,
        [Guid.Parse("d548826e-79b4-db40-a3d8-11116f7e8349")] = PasskeyAuthenticator.Bitwarden,
        [Guid.Parse("531126d6-e717-415c-9320-3d9aa6981239")] = PasskeyAuthenticator.Dashlane,
        [Guid.Parse("53414d53-554e-4700-0000-000000000000")] = PasskeyAuthenticator.SamsungPass,
        [Guid.Parse("50726f74-6f6e-5061-7373-50726f746f6e")] = PasskeyAuthenticator.ProtonPass,
        [Guid.Parse("fdb141b2-5d84-443e-8a35-4698c205a502")] = PasskeyAuthenticator.KeePassXc
    };

    public static PasskeyAuthenticator FromAaguid(Guid aaguid) =>
        ByAaguid.GetValueOrDefault(aaguid, PasskeyAuthenticator.Unknown);
}
