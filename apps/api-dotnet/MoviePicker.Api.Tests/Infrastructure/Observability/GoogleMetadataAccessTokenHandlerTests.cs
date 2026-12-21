using System.Net;
using System.Text;
using MoviePicker.Api.Infrastructure.Observability;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Observability;

public sealed class GoogleMetadataAccessTokenHandlerTests
{
    private static readonly Uri TelemetryEndpoint = new("https://telemetry.googleapis.com/v1/traces");

    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 21, 12, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class FakeNetwork : HttpMessageHandler
    {
        private int _issued;

        public List<HttpRequestMessage> MetadataRequests { get; } = [];

        public List<string?> ForwardedAuthorizations { get; } = [];

        public HttpStatusCode MetadataStatus { get; set; } = HttpStatusCode.OK;

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(Answer(request));

        protected override HttpResponseMessage Send(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Answer(request);

        private HttpResponseMessage Answer(HttpRequestMessage request)
        {
            if (request.RequestUri!.Host == "metadata.google.internal")
            {
                MetadataRequests.Add(request);
                _issued++;
                var body = $$"""{"access_token":"token-{{_issued}}","expires_in":3599,"token_type":"Bearer"}""";
                return new HttpResponseMessage(MetadataStatus)
                {
                    Content = new StringContent(body, Encoding.UTF8, "application/json")
                };
            }

            ForwardedAuthorizations.Add(request.Headers.Authorization?.ToString());
            return new HttpResponseMessage(HttpStatusCode.OK);
        }
    }

    private static (HttpClient Client, FakeNetwork Network, ManualClock Clock) CreateClient()
    {
        var network = new FakeNetwork();
        var clock = new ManualClock();
        var client = new HttpClient(new GoogleMetadataAccessTokenHandler(clock) { InnerHandler = network });
        return (client, network, clock);
    }

    [Fact]
    public async Task SendAsync_SignsTheExportWithTheTokenOfTheRuntimeIdentity()
    {
        var (client, network, _) = CreateClient();

        await client.PostAsync(TelemetryEndpoint, new ByteArrayContent([1]));

        var metadata = Assert.Single(network.MetadataRequests);
        Assert.Equal(
            "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
            metadata.RequestUri!.ToString());
        Assert.Equal("Google", Assert.Single(metadata.Headers.GetValues("Metadata-Flavor")));
        Assert.Equal(["Bearer token-1"], network.ForwardedAuthorizations);
    }

    [Fact]
    public async Task SendAsync_ReusesTheTokenUntilItNearlyExpires()
    {
        var (client, network, clock) = CreateClient();

        await client.PostAsync(TelemetryEndpoint, new ByteArrayContent([1]));
        clock.Now = clock.Now.AddMinutes(50);
        await client.PostAsync(TelemetryEndpoint, new ByteArrayContent([1]));
        clock.Now = clock.Now.AddMinutes(6);
        await client.PostAsync(TelemetryEndpoint, new ByteArrayContent([1]));

        Assert.Equal(2, network.MetadataRequests.Count);
        Assert.Equal(["Bearer token-1", "Bearer token-1", "Bearer token-2"], network.ForwardedAuthorizations);
    }

    [Fact]
    public async Task SendAsync_RefusedToken_FailsTheExportWithoutSendingIt()
    {
        var (client, network, _) = CreateClient();
        network.MetadataStatus = HttpStatusCode.Forbidden;

        await Assert.ThrowsAsync<HttpRequestException>(() => client.PostAsync(TelemetryEndpoint, new ByteArrayContent([1])));

        Assert.Empty(network.ForwardedAuthorizations);
    }

    [Fact]
    public void Send_SignsTheSynchronousExportOfTheOtlpExporter()
    {
        var (client, network, _) = CreateClient();

        using var response = client.Send(new HttpRequestMessage(HttpMethod.Post, TelemetryEndpoint) { Content = new ByteArrayContent([1]) });

        var metadata = Assert.Single(network.MetadataRequests);
        Assert.Equal("Google", Assert.Single(metadata.Headers.GetValues("Metadata-Flavor")));
        Assert.Equal(["Bearer token-1"], network.ForwardedAuthorizations);
    }

    [Fact]
    public async Task Send_SharesTheTokenWithTheAsynchronousPath()
    {
        var (client, network, clock) = CreateClient();

        await client.PostAsync(TelemetryEndpoint, new ByteArrayContent([1]));
        clock.Now = clock.Now.AddMinutes(50);
        using var reused = client.Send(new HttpRequestMessage(HttpMethod.Post, TelemetryEndpoint));
        clock.Now = clock.Now.AddMinutes(6);
        using var refreshed = client.Send(new HttpRequestMessage(HttpMethod.Post, TelemetryEndpoint));

        Assert.Equal(2, network.MetadataRequests.Count);
        Assert.Equal(["Bearer token-1", "Bearer token-1", "Bearer token-2"], network.ForwardedAuthorizations);
    }

    [Fact]
    public void Send_RefusedToken_FailsTheExportWithoutSendingIt()
    {
        var (client, network, _) = CreateClient();
        network.MetadataStatus = HttpStatusCode.Forbidden;

        Assert.Throws<HttpRequestException>(() => client.Send(new HttpRequestMessage(HttpMethod.Post, TelemetryEndpoint)));

        Assert.Empty(network.ForwardedAuthorizations);
    }
}
