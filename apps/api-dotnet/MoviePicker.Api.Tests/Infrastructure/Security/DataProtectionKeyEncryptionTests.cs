using System.Security.Cryptography;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Infrastructure;
using MoviePicker.Api.Infrastructure.Security;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Security;

public sealed class DataProtectionKeyEncryptionTests
{
    private const string Purpose = "auth-cookie";
    private const string Payload = "session-ticket";

    private static readonly string KeyA = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
    private static readonly string KeyB = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

    private static DataProtectionKeyEncryptionKey KeyFrom(string? value) =>
        DataProtectionKeyEncryptionKey.From(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [DataProtectionKeyEncryptionKey.ConfigurationKey] = value })
            .Build());

    private static IDataProtector Protector(IXmlRepository keyRing, string? encryptionKey)
    {
        var key = KeyFrom(encryptionKey);
        var services = new ServiceCollection();
        services.AddSingleton(key);
        services.AddDataProtection().SetApplicationName("MoviePicker");
        services.Configure<KeyManagementOptions>(options =>
        {
            options.XmlRepository = keyRing;
            options.XmlEncryptor = key.CreateEncryptor();
        });
        return services.BuildServiceProvider().GetRequiredService<IDataProtectionProvider>().CreateProtector(Purpose);
    }

    private static string StoredXml(MemoryKeyRing keyRing) =>
        string.Concat(keyRing.GetAllElements().Select(e => e.ToString(SaveOptions.DisableFormatting)));

    [Fact]
    public void WithAKey_TheKeyRingIsStoredSealed_AndAnotherInstanceReadsIt()
    {
        var keyRing = new MemoryKeyRing();

        var protectedPayload = Protector(keyRing, KeyA).Protect(Payload);

        Assert.Contains("encryptedSecret", StoredXml(keyRing));
        Assert.DoesNotContain("requiresEncryption", StoredXml(keyRing));
        Assert.Equal(Payload, Protector(keyRing, KeyA).Unprotect(protectedPayload));
    }

    [Fact]
    public void WithoutAKey_TheKeyRingKeepsItsPlainForm()
    {
        var keyRing = new MemoryKeyRing();

        var protectedPayload = Protector(keyRing, null).Protect(Payload);

        Assert.Contains("requiresEncryption", StoredXml(keyRing));
        Assert.Equal(Payload, Protector(keyRing, null).Unprotect(protectedPayload));
    }

    [Fact]
    public void AnotherKey_CannotOpenTheSealedKeyRing()
    {
        var keyRing = new MemoryKeyRing();
        var protectedPayload = Protector(keyRing, KeyA).Protect(Payload);

        Assert.ThrowsAny<CryptographicException>(() => Protector(keyRing, KeyB).Unprotect(protectedPayload));
    }

    [Fact]
    public void NoKeyAnyMore_CannotOpenTheSealedKeyRing()
    {
        var keyRing = new MemoryKeyRing();
        var protectedPayload = Protector(keyRing, KeyA).Protect(Payload);

        Assert.ThrowsAny<CryptographicException>(() => Protector(keyRing, null).Unprotect(protectedPayload));
    }

    [Fact]
    public void SealingAPlainKeyRing_KeepsWhatItAlreadyProtected()
    {
        var keyRing = new MemoryKeyRing();
        var protectedPayload = Protector(keyRing, null).Protect(Payload);
        var encryptor = KeyFrom(KeyA).CreateEncryptor()!;

        foreach (var (name, element) in keyRing.Named())
            keyRing.StoreElement(DataProtectionKeySealing.Seal(element, encryptor) ?? element, name);

        Assert.DoesNotContain("requiresEncryption", StoredXml(keyRing));
        Assert.Equal(Payload, Protector(keyRing, KeyA).Unprotect(protectedPayload));
    }

    [Fact]
    public void SealingAnAlreadySealedKey_ChangesNothing()
    {
        var keyRing = new MemoryKeyRing();
        Protector(keyRing, KeyA).Protect(Payload);
        var encryptor = KeyFrom(KeyA).CreateEncryptor()!;

        Assert.All(keyRing.GetAllElements(), element => Assert.Null(DataProtectionKeySealing.Seal(element, encryptor)));
    }

    [Fact]
    public void NoConfiguredKey_GivesNoEncryptor()
    {
        Assert.False(KeyFrom(null).IsConfigured);
        Assert.False(KeyFrom("  ").IsConfigured);
        Assert.Null(KeyFrom(null).CreateEncryptor());
    }

    [Theory]
    [InlineData("not base64 at all")]
    [InlineData("c2hvcnQ=")]
    public void AMalformedKey_StopsTheStartup(string value)
    {
        var ex = Assert.Throws<InvalidOperationException>(() => KeyFrom(value));

        Assert.Contains(DataProtectionKeyEncryptionKey.ConfigurationKey, ex.Message);
    }

    [Fact]
    public async Task WithoutMongo_TheKeyRingGuardHasNothingToCheck()
    {
        var guard = new DataProtectionKeyRingGuard(null, KeyFrom(null));

        var failure = await Record.ExceptionAsync(async () =>
        {
            await guard.StartAsync(CancellationToken.None);
            await guard.StopAsync(CancellationToken.None);
        });

        Assert.Null(failure);
    }

    [Fact]
    public void TheDecryptorTypeName_NeverChanges_BecauseTheStoredKeysNameIt()
    {
        Assert.Equal("MoviePicker.Api.Infrastructure.Security.AesGcmXmlDecryptor", typeof(AesGcmXmlDecryptor).FullName);
        Assert.Equal("MoviePicker.Api", typeof(AesGcmXmlDecryptor).Assembly.GetName().Name);
    }

    private sealed class MemoryKeyRing : IXmlRepository
    {
        private readonly Dictionary<string, XElement> _elements = [];

        public IReadOnlyCollection<XElement> GetAllElements() => _elements.Values.Select(e => new XElement(e)).ToList();

        public List<(string Name, XElement Element)> Named() =>
            _elements.Select(pair => (pair.Key, new XElement(pair.Value))).ToList();

        public void StoreElement(XElement element, string friendlyName) => _elements[friendlyName] = new XElement(element);
    }
}
