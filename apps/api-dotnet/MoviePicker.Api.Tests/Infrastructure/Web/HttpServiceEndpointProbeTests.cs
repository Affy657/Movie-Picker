using System.Net;
using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using Moq.Protected;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class HttpServiceEndpointProbeTests
{
    private const string ReadyReport =
        """{"status":"ready","service":"movie-picker-api","release":"abc","dependencies":[{"name":"mongodb","status":"ok","durationMs":4}]}""";

    private readonly List<Uri> _requests = [];
    private Func<HttpResponseMessage> _respond = () => new HttpResponseMessage(HttpStatusCode.OK);

    private HttpServiceEndpointProbe CreateSut()
    {
        var handler = new Mock<HttpMessageHandler>();
        handler.Protected()
            .Setup<Task<HttpResponseMessage>>("SendAsync", ItExpr.IsAny<HttpRequestMessage>(), ItExpr.IsAny<CancellationToken>())
            .Returns((HttpRequestMessage request, CancellationToken _) =>
            {
                _requests.Add(request.RequestUri!);
                return Task.FromResult(_respond());
            });
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(HttpServiceEndpointProbe.HttpClientName)).Returns(() => new HttpClient(handler.Object));
        return new HttpServiceEndpointProbe(
            factory.Object,
            Options.Create(new MoviePickerOptions
            {
                PublicWebBaseUrl = "https://web.example/",
                PublicApiBaseUrl = "https://api.example/",
            }),
            TimeProvider.System,
            NullLogger<HttpServiceEndpointProbe>.Instance);
    }

    private void Serve(HttpStatusCode status, string body, string mediaType = "text/html") =>
        _respond = () => new HttpResponseMessage(status) { Content = new StringContent(body, Encoding.UTF8, mediaType) };

    private static string Shell(string head = "") =>
        $"<!doctype html><html><head>{head}</head><body><div id=\"root\"></div></body></html>";

    [Fact]
    public async Task ProbeSiteAsync_ShellServed_IsUpWithTheVersionItAnnounces()
    {
        Serve(HttpStatusCode.OK, Shell("<meta name=\"version\" content=\"1.75.0\">"));

        var result = await CreateSut().ProbeSiteAsync();

        Assert.Equal(new SiteProbeResult(true, "1.75.0"), result);
        Assert.Equal(new Uri("https://web.example/"), Assert.Single(_requests));
    }

    [Fact]
    public async Task ProbeSiteAsync_ShellWithoutVersion_IsUpWithoutVersion()
    {
        Serve(HttpStatusCode.OK, Shell());

        Assert.Equal(new SiteProbeResult(true, null), await CreateSut().ProbeSiteAsync());
    }

    [Theory]
    [InlineData("<script>alert(1)</script>")]
    [InlineData("1.75.0-a-very-long-suffix-that-no-release-carries")]
    public async Task ProbeSiteAsync_VersionThatIsNotAReleaseNumber_IsLeftOut(string version)
    {
        Serve(HttpStatusCode.OK, Shell($"<meta name=\"version\" content=\"{version}\">"));

        Assert.Null((await CreateSut().ProbeSiteAsync()).Version);
    }

    [Theory]
    [InlineData(HttpStatusCode.ServiceUnavailable, "<html><div id=\"root\"></div></html>")]
    [InlineData(HttpStatusCode.OK, "<html><body>Site Not Found</body></html>")]
    public async Task ProbeSiteAsync_NoApplicationShell_IsDown(HttpStatusCode status, string body)
    {
        Serve(status, body);

        Assert.Equal(new SiteProbeResult(false, null), await CreateSut().ProbeSiteAsync());
    }

    [Fact]
    public async Task ProbeSiteAsync_NetworkFailure_IsDown()
    {
        _respond = () => throw new HttpRequestException("unreachable");

        Assert.Equal(new SiteProbeResult(false, null), await CreateSut().ProbeSiteAsync());
    }

    [Fact]
    public async Task ProbeApiAsync_ReadyReport_IsUpWithTheDatabaseAndTheTimeItTook()
    {
        Serve(HttpStatusCode.OK, ReadyReport, "application/json");

        var result = await CreateSut().ProbeApiAsync();

        Assert.True(result.Up);
        Assert.True(result.DatabaseUp);
        Assert.NotNull(result.LatencyMs);
        Assert.Equal(new Uri("https://api.example/health/ready"), Assert.Single(_requests));
    }

    [Theory]
    [InlineData("unavailable", false)]
    [InlineData("not-configured", null)]
    public async Task ProbeApiAsync_DatabaseNotAnswering_IsUpWithTheDatabaseState(string databaseStatus, bool? expected)
    {
        Serve(
            HttpStatusCode.ServiceUnavailable,
            ReadyReport.Replace("\"status\":\"ok\"", $"\"status\":\"{databaseStatus}\"", StringComparison.Ordinal),
            "application/json");

        var result = await CreateSut().ProbeApiAsync();

        Assert.True(result.Up);
        Assert.Equal(expected, result.DatabaseUp);
    }

    [Theory]
    [InlineData(HttpStatusCode.BadGateway, "<html>Bad gateway</html>", "text/html")]
    [InlineData(HttpStatusCode.OK, "{\"unexpected\":true}", "application/json")]
    [InlineData(HttpStatusCode.OK, "not json", "application/json")]
    public async Task ProbeApiAsync_NoReadinessReport_IsDown(HttpStatusCode status, string body, string mediaType)
    {
        Serve(status, body, mediaType);

        Assert.Equal(new ApiProbeResult(false, null, null), await CreateSut().ProbeApiAsync());
    }

    [Fact]
    public async Task ProbeApiAsync_Timeout_IsDown()
    {
        _respond = () => throw new TaskCanceledException("timeout");

        Assert.Equal(new ApiProbeResult(false, null, null), await CreateSut().ProbeApiAsync());
    }
}
