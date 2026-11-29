using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Passkeys;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class PasskeysTests
{
    private static readonly DateTimeOffset Now = new(2026, 11, 29, 12, 0, 0, TimeSpan.Zero);

    [Theory]
    [InlineData("fbfc3007-154e-4ecc-8c0b-6e020557d7bd", PasskeyAuthenticator.ICloudKeychain)]
    [InlineData("dd4ec289-e01d-41c9-bb89-70fa845d4bf2", PasskeyAuthenticator.ICloudKeychain)]
    [InlineData("ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4", PasskeyAuthenticator.GooglePasswordManager)]
    [InlineData("adce0002-35bc-c60a-648b-0b25f1f05503", PasskeyAuthenticator.ChromeOnMac)]
    [InlineData("08987058-cadc-4b81-b6e1-30de50dcbe96", PasskeyAuthenticator.WindowsHello)]
    [InlineData("9ddd1817-af5a-4672-a2b9-3e3dd95000a9", PasskeyAuthenticator.WindowsHello)]
    [InlineData("6028b017-b1d4-4c02-b4b3-afcdafc96bb2", PasskeyAuthenticator.WindowsHello)]
    [InlineData("771b48fd-d3d4-4f74-9232-fc157ab0507a", PasskeyAuthenticator.MicrosoftPasswordManager)]
    [InlineData("bada5566-a7aa-401f-bd96-45619a55120d", PasskeyAuthenticator.OnePassword)]
    [InlineData("d548826e-79b4-db40-a3d8-11116f7e8349", PasskeyAuthenticator.Bitwarden)]
    [InlineData("531126d6-e717-415c-9320-3d9aa6981239", PasskeyAuthenticator.Dashlane)]
    [InlineData("53414d53-554e-4700-0000-000000000000", PasskeyAuthenticator.SamsungPass)]
    [InlineData("50726f74-6f6e-5061-7373-50726f746f6e", PasskeyAuthenticator.ProtonPass)]
    [InlineData("fdb141b2-5d84-443e-8a35-4698c205a502", PasskeyAuthenticator.KeePassXc)]
    [InlineData("00000000-0000-0000-0000-000000000000", PasskeyAuthenticator.Unknown)]
    [InlineData("11111111-2222-3333-4444-555555555555", PasskeyAuthenticator.Unknown)]
    public void Authenticator_IsReadFromTheAaguid(string aaguid, PasskeyAuthenticator expected) =>
        Assert.Equal(expected, PasskeyAuthenticators.FromAaguid(Guid.Parse(aaguid)));

    [Theory]
    [InlineData("  Mon   téléphone ", "Mon téléphone")]
    [InlineData("Clé\u202E USB", "Clé USB")]
    [InlineData("Line\nbreak", "Line break")]
    public void CleanName_TrimsAndFoldsWhitespace(string raw, string expected) =>
        Assert.Equal(expected, PasskeyRules.CleanName(raw));

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("ㅤ")]
    [InlineData(null)]
    public void CleanName_Blank_IsNull(string? raw) => Assert.Null(PasskeyRules.CleanName(raw));

    [Fact]
    public void CleanName_TooLong_IsNull()
    {
        Assert.NotNull(PasskeyRules.CleanName(new string('a', PasskeyRules.NameMaxLength)));
        Assert.Null(PasskeyRules.CleanName(new string('a', PasskeyRules.NameMaxLength + 1)));
    }

    [Fact]
    public void CanRemove_WithAPassword_IsTrueEvenForTheLastPasskey()
    {
        var user = UserWith(password: true, passkeys: 1);

        Assert.True(PasskeyRules.CanRemove(user, "pk0"));
    }

    [Fact]
    public void CanRemove_WithALinkedProvider_IsTrue()
    {
        var user = UserWith(password: false, passkeys: 1) with
        {
            Identities = [new LinkedIdentity { Provider = "google", Subject = "g-1", Email = "lea@example.com", LinkedAt = Now }]
        };

        Assert.True(PasskeyRules.CanRemove(user, "pk0"));
    }

    [Fact]
    public void CanRemove_AnotherPasskeyLeft_IsTrue()
    {
        var user = UserWith(password: false, passkeys: 2);

        Assert.True(PasskeyRules.CanRemove(user, "pk0"));
    }

    [Fact]
    public void CanRemove_TheOnlyWayIn_IsFalse()
    {
        var user = UserWith(password: false, passkeys: 1);

        Assert.False(PasskeyRules.CanRemove(user, "pk0"));
    }

    [Fact]
    public void HasOtherSignInMethod_CountsPasskeysBesideTheProviders()
    {
        Assert.True(PasskeyRules.HasSignInMethodBesides(UserWith(password: false, passkeys: 1), "google"));
        Assert.False(PasskeyRules.HasSignInMethodBesides(UserWith(password: false, passkeys: 0), "google"));
    }

    [Fact]
    public void PromptDue_NoPasskeyAndNeverSnoozed_IsTrue() =>
        Assert.True(PasskeyRules.IsPromptDue(UserWith(password: true, passkeys: 0), Now));

    [Fact]
    public void PromptDue_WhileSnoozed_IsFalse()
    {
        var user = UserWith(password: true, passkeys: 0) with { PasskeyPromptSnoozedUntil = Now.AddMinutes(1) };

        Assert.False(PasskeyRules.IsPromptDue(user, Now));
        Assert.True(PasskeyRules.IsPromptDue(user, Now.AddMinutes(1)));
    }

    [Fact]
    public void PromptDue_WithAPasskey_IsFalse() =>
        Assert.False(PasskeyRules.IsPromptDue(UserWith(password: true, passkeys: 1), Now));

    [Fact]
    public void SnoozeEnd_IsThirtyDaysLater() =>
        Assert.Equal(Now.AddDays(30), PasskeyRules.SnoozeEnd(Now));

    private static User UserWith(bool password, int passkeys) => new()
    {
        Id = "507f1f77bcf86cd799439011",
        Email = "lea@example.com",
        PasswordHash = password ? "HASHED" : string.Empty,
        Passkeys = Enumerable.Range(0, passkeys).Select(i => new Passkey
        {
            Id = $"pk{i}",
            CredentialId = $"cred-{i}",
            PublicKey = [1, 2, 3],
            CreatedAt = Now
        }).ToList()
    };
}
