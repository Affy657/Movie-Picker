using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace MoviePicker.Api.Infrastructure.Observability;

internal sealed class GoogleMetadataAccessTokenHandler(TimeProvider clock) : DelegatingHandler
{
    internal const string MetadataHost = "metadata.google.internal";

    private static readonly Uri TokenEndpoint = new UriBuilder(Uri.UriSchemeHttp, MetadataHost)
    {
        Path = "computeMetadata/v1/instance/service-accounts/default/token",
    }.Uri;

    private static readonly TimeSpan RefreshMargin = TimeSpan.FromMinutes(5);

    private readonly SemaphoreSlim _refresh = new(1, 1);
    private string? _token;
    private DateTimeOffset _refreshAt;

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", await TokenAsync(cancellationToken));
        return await base.SendAsync(request, cancellationToken);
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
            _refresh.Dispose();
        base.Dispose(disposing);
    }

    private async Task<string> TokenAsync(CancellationToken cancellationToken)
    {
        if (_token is { } fresh && clock.GetUtcNow() < _refreshAt)
            return fresh;
        await _refresh.WaitAsync(cancellationToken);
        try
        {
            if (_token is { } refreshed && clock.GetUtcNow() < _refreshAt)
                return refreshed;
            using var tokenRequest = new HttpRequestMessage(HttpMethod.Get, TokenEndpoint);
            tokenRequest.Headers.Add("Metadata-Flavor", "Google");
            using var response = await base.SendAsync(tokenRequest, cancellationToken);
            response.EnsureSuccessStatusCode();
            var issued = await response.Content.ReadFromJsonAsync<IssuedToken>(cancellationToken)
                ?? throw new HttpRequestException("The metadata server answered without a token.");
            _token = issued.AccessToken;
            _refreshAt = clock.GetUtcNow() + TimeSpan.FromSeconds(issued.ExpiresInSeconds) - RefreshMargin;
            return issued.AccessToken;
        }
        finally
        {
            _refresh.Release();
        }
    }

    private sealed record IssuedToken(
        [property: JsonPropertyName("access_token")] string AccessToken,
        [property: JsonPropertyName("expires_in")] int ExpiresInSeconds);
}
