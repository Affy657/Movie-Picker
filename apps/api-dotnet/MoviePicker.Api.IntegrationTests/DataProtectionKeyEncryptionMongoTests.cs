using System.Security.Cryptography;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Infrastructure;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class DataProtectionKeyEncryptionMongoTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Payload = "session-ticket";

    private static readonly string EncryptionKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

    private readonly MoviePickerApplicationFactory _factory;

    public DataProtectionKeyEncryptionMongoTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private MongoCollectionFactory Collections => _factory.Services.GetRequiredService<MongoCollectionFactory>();

    private MongoXmlRepository Repository() => new(Collections);

    private static DataProtectionKeyEncryptionKey KeyFrom(string? value) =>
        DataProtectionKeyEncryptionKey.From(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [DataProtectionKeyEncryptionKey.ConfigurationKey] = value })
            .Build());

    private static IDataProtector Protector(MongoXmlRepository keyRing, string? encryptionKey)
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
        return services.BuildServiceProvider().GetRequiredService<IDataProtectionProvider>().CreateProtector("auth-cookie");
    }

    private string StoredXml() =>
        string.Concat(Repository().GetAllElements().Select(e => e.ToString(SaveOptions.DisableFormatting)));

    [Fact]
    public async Task TheMigration_SealsEveryPlainKey_AndTheyStillOpenWhatTheyProtected()
    {
        var plainProtector = Protector(Repository(), null);
        var protectedPayload = plainProtector.Protect(Payload);
        Assert.Contains("requiresEncryption", StoredXml());

        var sealedCount = await new SealDataProtectionKeysMigration(Collections, KeyFrom(EncryptionKey)).ExecuteAsync();

        Assert.True(sealedCount >= 1);
        Assert.DoesNotContain("requiresEncryption", StoredXml());
        Assert.Empty(Repository().GetElementsAwaitingEncryption());
        Assert.Equal(Payload, Protector(Repository(), EncryptionKey).Unprotect(protectedPayload));
        Assert.Equal(0, await new SealDataProtectionKeysMigration(Collections, KeyFrom(EncryptionKey)).ExecuteAsync());
    }

    [Fact]
    public async Task WithoutAKey_TheMigrationLeavesTheKeyRingAlone()
    {
        Protector(Repository(), null).Protect(Payload);
        var before = StoredXml();

        var sealedCount = await new SealDataProtectionKeysMigration(Collections, KeyFrom(null)).ExecuteAsync();

        Assert.Equal(0, sealedCount);
        Assert.Equal(before, StoredXml());
    }

    [Fact]
    public async Task ASealedKeyRing_RefusesToStartWithoutTheKey()
    {
        var name = "key-" + Guid.NewGuid().ToString("N");
        XNamespace dataProtection = "http://schemas.asp.net/2015/03/dataProtection";
        var plainKey = new XElement("sealedFixture", new XAttribute("id", name),
            new XElement("masterKey", new XAttribute(dataProtection + "requiresEncryption", "true"), new XElement("value", "c2VjcmV0")));
        Repository().StoreElement(DataProtectionKeySealing.Seal(plainKey, KeyFrom(EncryptionKey).CreateEncryptor()!)!, name);

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(
            () => new DataProtectionKeyRingGuard(Collections, KeyFrom(null)).StartAsync(CancellationToken.None));

        Assert.Contains(DataProtectionKeyEncryptionKey.ConfigurationKey, ex.Message);
        await new DataProtectionKeyRingGuard(Collections, KeyFrom(EncryptionKey)).StartAsync(CancellationToken.None);
    }
}
