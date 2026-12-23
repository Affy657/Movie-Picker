using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Security;

public sealed class PersonalDataKeyringTests
{
    private const string KmsKeyName = "projects/demo/locations/europe-west1/keyRings/ring/cryptoKeys/master";
    private const string Address = "member@example.test";

    private static readonly byte[] MasterKey = [.. Enumerable.Range(0, 32).Select(i => (byte)i)];
    private static readonly byte[] SealedMasterKey = [.. Enumerable.Range(0, 113).Select(i => (byte)i)];

    private sealed class FakeEnv(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class RecordingKms : IMasterKeyDecrypter
    {
        public List<(string KeyName, byte[] Ciphertext)> Calls { get; } = [];

        public Task<byte[]> DecryptAsync(string keyName, byte[] ciphertext, CancellationToken ct = default)
        {
            Calls.Add((keyName, ciphertext));
            return Task.FromResult(MasterKey);
        }
    }

    private static PersonalDataKeySettings Settings(string? masterKey, string? kmsKeyName, string? environment = null) =>
        PersonalDataKeySettings.From(
            new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    [PersonalDataKeySettings.MasterKeyVariable] = masterKey,
                    [PersonalDataKeySettings.KmsKeyVariable] = kmsKeyName
                })
                .Build(),
            new FakeEnv(environment ?? Environments.Development));

    [Fact]
    public async Task ASealedMasterKey_IsOpenedByKmsOnce()
    {
        var kms = new RecordingKms();
        var keyring = new PersonalDataKeyring(
            Settings(Convert.ToBase64String(SealedMasterKey), KmsKeyName, Environments.Production), kms);

        var first = await keyring.OpenAsync();
        var second = await keyring.OpenAsync();

        Assert.Same(first, second);
        var (keyName, ciphertext) = Assert.Single(kms.Calls);
        Assert.Equal(KmsKeyName, keyName);
        Assert.Equal(SealedMasterKey, ciphertext);
        Assert.Equal(PersonalDataKeys.FromMaster(MasterKey).FingerprintOf(Address), first!.FingerprintOf(Address));
    }

    [Fact]
    public async Task AClearMasterKey_NeverReachesKms()
    {
        var kms = new RecordingKms();
        var keyring = new PersonalDataKeyring(Settings(Convert.ToBase64String(MasterKey), null), kms);

        Assert.NotNull(await keyring.OpenAsync());
        Assert.Empty(kms.Calls);
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    public async Task WithoutAMasterKey_NothingIsSealed(string? masterKey)
    {
        var keyring = new PersonalDataKeyring(Settings(masterKey, KmsKeyName), new RecordingKms());

        Assert.Null(await keyring.OpenAsync());
    }

    [Fact]
    public void AClearMasterKey_IsRefusedInProduction()
    {
        var refused = Assert.Throws<InvalidOperationException>(
            () => Settings(Convert.ToBase64String(MasterKey), null, Environments.Production));

        Assert.Contains(PersonalDataKeySettings.KmsKeyVariable, refused.Message);
    }

    [Theory]
    [InlineData("not base64!")]
    [InlineData("c2hvcnQ=")]
    public void AMalformedMasterKey_IsRefusedWithoutRepeatingIt(string masterKey)
    {
        var refused = Assert.Throws<InvalidOperationException>(() => Settings(masterKey, null));

        Assert.DoesNotContain(masterKey, refused.ToString());
    }

    private sealed class ScriptedKms(HttpStatusCode status, object answer) : HttpMessageHandler, IHttpClientFactory
    {
        public HttpRequestMessage? Request { get; private set; }

        public string? Body { get; private set; }

        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Request = request;
            Body = await request.Content!.ReadAsStringAsync(cancellationToken);
            return new HttpResponseMessage(status) { Content = JsonContent.Create(answer) };
        }
    }

    [Fact]
    public async Task Decrypt_PostsTheCiphertextToTheKeyAndMayBeReplayed()
    {
        var kms = new ScriptedKms(HttpStatusCode.OK, new { plaintext = Convert.ToBase64String(MasterKey) });

        var clear = await new CloudKmsMasterKeyDecrypter(kms).DecryptAsync(KmsKeyName, SealedMasterKey);

        Assert.Equal(MasterKey, clear);
        Assert.Equal(HttpMethod.Post, kms.Request!.Method);
        Assert.Equal($"https://cloudkms.googleapis.com/v1/{KmsKeyName}:decrypt", kms.Request.RequestUri!.ToString());
        Assert.True(kms.Request.Headers.Contains(OutboundResilience.IdempotencyKeyHeader));
        Assert.Equal(Convert.ToBase64String(SealedMasterKey), JsonDocument.Parse(kms.Body!).RootElement.GetProperty("ciphertext").GetString());
    }

    [Theory]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.OK)]
    public async Task Decrypt_WithoutAPlaintext_Fails(HttpStatusCode status)
    {
        var kms = new ScriptedKms(status, new { });

        await Assert.ThrowsAsync<HttpRequestException>(
            () => new CloudKmsMasterKeyDecrypter(kms).DecryptAsync(KmsKeyName, SealedMasterKey));
    }
}
