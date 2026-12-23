using System.Security.Cryptography;
using System.Text;
using CsCheck;
using MoviePicker.Api.Infrastructure.Security;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Security;

public sealed class PersonalDataKeysTests
{
    private const string AccountId = "665f1c2ab7e3a94d10c8e001";
    private const string OtherAccountId = "665f1c2ab7e3a94d10c8e002";
    private const string Field = "email";
    private const string Address = "alice@example.com";

    private static readonly byte[] Master = Enumerable.Range(0, 32).Select(i => (byte)i).ToArray();
    private static readonly byte[] OtherMaster = Enumerable.Range(100, 32).Select(i => (byte)i).ToArray();

    [Fact]
    public void Seal_ThenOpen_ReturnsAnyText() =>
        Gen.String.Sample(text =>
        {
            var cipher = NewCipher(out _);
            Assert.Equal(text, cipher.Open(Field, cipher.Seal(Field, text)));
        });

    [Fact]
    public void Seal_HidesTheText_AndNeverRepeatsItself()
    {
        var cipher = NewCipher(out _);

        var first = cipher.Seal(Field, Address);
        var second = cipher.Seal(Field, Address);

        Assert.NotEqual(first, second);
        Assert.Equal(-1, first.AsSpan().IndexOf(Encoding.UTF8.GetBytes(Address)));
    }

    [Fact]
    public void AWrappedKey_OpensAgainOnAnotherInstance()
    {
        var cipher = NewCipher(out var wrapped);
        var payload = cipher.Seal(Field, Address);

        var elsewhere = PersonalDataKeys.FromMaster(Master).OpenAccountKey(AccountId, wrapped);

        Assert.Equal(Address, elsewhere.Open(Field, payload));
    }

    [Fact]
    public void ValuesStoredByAnEarlierVersion_StillOpen()
    {
        const string storedKey =
            "01000102030405060708090a0bbbfd6a4067319dcf02ef43eb75b49f74b5293edbed87a73d92787a79b8bac29ed85c62af52861f401418624ff11f27e6";
        const string storedAddress =
            "0132333435363738393a3b3c3d2b20f9c1c2cdd1ab24c6daf4620d12548ea150060983b662ed0fb432bb5e8b428a";
        const string storedFingerprint = "be4f7c0fdbe3c1423954961a5f3a3ff5bf319bf1505a481725b9a3a41c3019ef";
        var keys = PersonalDataKeys.FromMaster(Master);

        var cipher = keys.OpenAccountKey(AccountId, Convert.FromHexString(storedKey));

        Assert.Equal(Address, cipher.Open(Field, Convert.FromHexString(storedAddress)));
        Assert.Equal(storedFingerprint, keys.FingerprintOf(Address));
    }

    [Fact]
    public void AWrappedKey_DoesNotOpenForAnotherAccount()
    {
        var keys = PersonalDataKeys.FromMaster(Master);
        var wrapped = keys.CreateAccountKey(AccountId);

        Assert.ThrowsAny<CryptographicException>(() => keys.OpenAccountKey(OtherAccountId, wrapped));
    }

    [Fact]
    public void AWrappedKey_DoesNotOpenWithAnotherMaster()
    {
        var wrapped = PersonalDataKeys.FromMaster(Master).CreateAccountKey(AccountId);

        Assert.ThrowsAny<CryptographicException>(
            () => PersonalDataKeys.FromMaster(OtherMaster).OpenAccountKey(AccountId, wrapped));
    }

    [Fact]
    public void APayload_DoesNotOpenUnderAnotherField()
    {
        var cipher = NewCipher(out _);

        Assert.ThrowsAny<CryptographicException>(() => cipher.Open("identities.google", cipher.Seal(Field, Address)));
    }

    [Fact]
    public void APayload_DoesNotOpenWithTheKeyOfAnotherAccount()
    {
        var keys = PersonalDataKeys.FromMaster(Master);
        var alice = keys.OpenAccountKey(AccountId, keys.CreateAccountKey(AccountId));
        var bob = keys.OpenAccountKey(OtherAccountId, keys.CreateAccountKey(OtherAccountId));

        Assert.ThrowsAny<CryptographicException>(() => bob.Open(Field, alice.Seal(Field, Address)));
    }

    [Fact]
    public void AnyChangedByte_IsRefused()
    {
        var cipher = NewCipher(out _);
        var payload = cipher.Seal(Field, Address);

        for (var index = 0; index < payload.Length; index++)
        {
            var altered = payload.ToArray();
            altered[index] ^= 1;
            Assert.ThrowsAny<CryptographicException>(() => cipher.Open(Field, altered));
        }
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(28)]
    public void ATruncatedPayload_IsRefused(int length)
    {
        var cipher = NewCipher(out _);
        var payload = cipher.Seal(Field, Address)[..length];

        Assert.ThrowsAny<CryptographicException>(() => cipher.Open(Field, payload));
    }

    [Fact]
    public void Fingerprint_IgnoresCaseAndOuterSpaces()
    {
        var keys = PersonalDataKeys.FromMaster(Master);

        Assert.Equal(keys.FingerprintOf(Address), keys.FingerprintOf("  Alice@Example.COM "));
        Assert.NotEqual(keys.FingerprintOf(Address), keys.FingerprintOf("bob@example.com"));
    }

    [Fact]
    public void Fingerprint_DependsOnTheMaster()
    {
        Assert.NotEqual(
            PersonalDataKeys.FromMaster(Master).FingerprintOf(Address),
            PersonalDataKeys.FromMaster(OtherMaster).FingerprintOf(Address));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(16)]
    [InlineData(33)]
    public void AMasterOfTheWrongSize_IsRefused(int size)
    {
        Assert.Throws<ArgumentException>(() => PersonalDataKeys.FromMaster(new byte[size]));
    }

    private static AccountCipher NewCipher(out byte[] wrapped)
    {
        var keys = PersonalDataKeys.FromMaster(Master);
        wrapped = keys.CreateAccountKey(AccountId);
        return keys.OpenAccountKey(AccountId, wrapped);
    }
}
