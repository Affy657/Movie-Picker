using System.Collections.Concurrent;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.CspReports;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class CspReportsEndpointsTests : IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private const string Route = "/api/v1/csp-reports";

    private readonly WebApplicationFactory<Program> _host;
    private readonly RecordingSink _sink = new();

    public CspReportsEndpointsTests(MoviePickerApplicationFactory factory)
    {
        _host = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<ICspViolationSink>();
            services.AddSingleton<ICspViolationSink>(_sink);
        }));
    }

    public void Dispose() => _host.Dispose();

    private sealed class RecordingSink : ICspViolationSink
    {
        public ConcurrentQueue<CspViolation> Violations { get; } = new();

        public void Report(CspViolation violation) => Violations.Enqueue(violation);
    }

    private async Task<HttpResponseMessage> PostAsync(string body, string mediaType)
    {
        using var content = new StringContent(body, Encoding.UTF8, mediaType);
        return await _host.CreateClient().PostAsync(Route, content);
    }

    [Fact]
    public async Task Receive_TheLegacyReportOfReportUri_ForwardsTheViolation()
    {
        var res = await PostAsync(
            """{"csp-report":{"document-uri":"https://www.movie-picker.fr/tech","effective-directive":"style-src-elem","blocked-uri":"inline"}}""",
            "application/csp-report");

        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        var violation = Assert.Single(_sink.Violations);
        Assert.Equal("style-src-elem", violation.EffectiveDirective);
    }

    [Fact]
    public async Task Receive_AReportingApiBatch_ForwardsItsViolations()
    {
        var res = await PostAsync(
            """[{"type":"csp-violation","body":{"documentURL":"https://www.movie-picker.fr/","effectiveDirective":"img-src","blockedURL":"https://evil.example/a.png"}}]""",
            "application/reports+json");

        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        var violation = Assert.Single(_sink.Violations);
        Assert.Equal("https://evil.example/a.png", violation.BlockedUrl);
    }

    [Fact]
    public async Task Receive_ABodyWithoutViolation_AnswersNoContentAndForwardsNothing()
    {
        var res = await PostAsync("not a report", "text/plain");

        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        Assert.Empty(_sink.Violations);
    }
}
