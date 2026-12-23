using System.Net.Http.Json;
using System.Text.Json.Serialization;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class CloudKmsMasterKeyDecrypter : IMasterKeyDecrypter
{
    public const string HttpClientName = nameof(CloudKmsMasterKeyDecrypter);

    public static readonly Uri KmsApi = new("https://cloudkms.googleapis.com/");

    public static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(5);

    private readonly IHttpClientFactory _clients;

    public CloudKmsMasterKeyDecrypter(IHttpClientFactory clients)
    {
        _clients = clients;
    }

    public async Task<byte[]> DecryptAsync(string keyName, byte[] ciphertext, CancellationToken ct = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, new Uri(KmsApi, $"v1/{keyName}:decrypt"))
        {
            Content = JsonContent.Create(new DecryptRequest(ciphertext))
        };
        request.Headers.Add(OutboundResilience.IdempotencyKeyHeader, Guid.NewGuid().ToString("N"));

        using var response = await _clients.CreateClient(HttpClientName).SendAsync(request, ct);
        response.EnsureSuccessStatusCode();
        var decrypted = await response.Content.ReadFromJsonAsync<DecryptResponse>(ct);
        return decrypted?.Plaintext ?? throw new HttpRequestException("Cloud KMS answered without the decrypted master key.");
    }

    private sealed record DecryptRequest([property: JsonPropertyName("ciphertext")] byte[] Ciphertext);

    private sealed record DecryptResponse([property: JsonPropertyName("plaintext")] byte[]? Plaintext);
}
