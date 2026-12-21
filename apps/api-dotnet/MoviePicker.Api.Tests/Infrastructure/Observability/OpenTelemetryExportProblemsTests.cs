using System.Diagnostics;
using System.Net;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Infrastructure.Observability;
using MoviePicker.Api.Tests.Logging;
using OpenTelemetry;
using OpenTelemetry.Exporter;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Observability;

[Collection(ActivityListenerCollection.Name)]
public sealed class OpenTelemetryExportProblemsTests
{
    private sealed class ManualClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2026, 12, 21, 21, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class RefusingTelemetryApi : HttpMessageHandler
    {
        protected override HttpResponseMessage Send(HttpRequestMessage request, CancellationToken cancellationToken) =>
            new(HttpStatusCode.Unauthorized);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(Send(request, cancellationToken));
    }

    private static OtlpTraceExporter RefusedExporter() =>
        new(new OtlpExporterOptions
        {
            Endpoint = new Uri("https://telemetry.googleapis.com/v1/traces"),
            Protocol = OtlpExportProtocol.HttpProtobuf,
            HttpClientFactory = () => new HttpClient(new RefusingTelemetryApi()),
        });

    private static ExportResult ExportOneSpan(OtlpTraceExporter exporter)
    {
        using var activity = new Activity("GET /api/v1/events").Start();
        activity.Stop();
        return exporter.Export(new Batch<Activity>([activity], 1));
    }

    private static IEnumerable<string> Warnings(CapturingLogger<OpenTelemetryExportProblems> logger) =>
        logger.Entries.Where(e => e.Level == LogLevel.Warning).Select(e => e.Message);

    [Fact]
    public async Task RefusedExport_IsWrittenToTheApiLogs()
    {
        var logger = new CapturingLogger<OpenTelemetryExportProblems>();
        using var problems = new OpenTelemetryExportProblems(logger, new ManualClock());
        await problems.StartAsync(CancellationToken.None);
        using var exporter = RefusedExporter();

        Assert.Equal(ExportResult.Failure, ExportOneSpan(exporter));

        Assert.Contains(Warnings(logger), message => message.StartsWith("OpenTelemetry could not export the telemetry", StringComparison.Ordinal));
    }

    [Fact]
    public async Task RepeatedRefusals_AreWrittenOncePerQuietPeriod()
    {
        var logger = new CapturingLogger<OpenTelemetryExportProblems>();
        var clock = new ManualClock();
        using var problems = new OpenTelemetryExportProblems(logger, clock);
        await problems.StartAsync(CancellationToken.None);
        using var exporter = RefusedExporter();

        ExportOneSpan(exporter);
        var afterFirst = Warnings(logger).Count();
        ExportOneSpan(exporter);
        var afterSecond = Warnings(logger).Count();
        clock.Now += OpenTelemetryExportProblems.QuietPeriod;
        ExportOneSpan(exporter);

        Assert.True(afterFirst > 0);
        Assert.Equal(afterFirst, afterSecond);
        Assert.True(Warnings(logger).Count() > afterSecond);
    }

    [Fact]
    public async Task Stopped_NoLongerWritesAnything()
    {
        var logger = new CapturingLogger<OpenTelemetryExportProblems>();
        using var problems = new OpenTelemetryExportProblems(logger, new ManualClock());
        await problems.StartAsync(CancellationToken.None);
        await problems.StopAsync(CancellationToken.None);
        using var exporter = RefusedExporter();

        ExportOneSpan(exporter);

        Assert.Empty(Warnings(logger));
    }
}
