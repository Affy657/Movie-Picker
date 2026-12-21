using System.Net;
using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Domain.ServiceStatus;
using MoviePicker.Api.Infrastructure.Observability;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Observability;

public sealed class CloudMonitoringObjectiveSourceTests
{
    private static readonly DateTimeOffset End = new(2026, 12, 21, 17, 0, 0, TimeSpan.Zero);

    private sealed class MonitoringApi(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        public List<Uri> Requests { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            lock (Requests)
                Requests.Add(request.RequestUri!);
            return Task.FromResult(answer(request));
        }
    }

    private static HttpResponseMessage Json(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static string ParameterOf(Uri request, string name) => QueryHelpers.ParseQuery(request.Query)[name].ToString();

    private static string FilterOf(Uri request) => ParameterOf(request, "filter");

    private static string PointEndingDaysBefore(int daysBefore, string value) =>
        $$"""{"interval":{"startTime":"{{End.AddDays(-daysBefore - 1):O}}","endTime":"{{End.AddDays(-daysBefore):O}}"},"value":{{value}}}""";

    private static string Series(params string[] points) =>
        $$"""{"timeSeries":[{"points":[{{string.Join(',', points)}}]}]}""";

    private static readonly string Bounds = "[0.025,0.05,0.1,0.2,0.3,0.5,0.75,1]";

    private static HttpResponseMessage Answer(HttpRequestMessage request)
    {
        var filter = FilterOf(request.RequestUri!);
        if (filter.Contains("api_user_server_errors", StringComparison.Ordinal))
            return Json(Series(PointEndingDaysBefore(0, """{"int64Value":"3"}""")));
        if (filter.Contains("api_user_requests", StringComparison.Ordinal))
            return Json(Series(
                PointEndingDaysBefore(0, """{"int64Value":"1000"}"""),
                PointEndingDaysBefore(2, """{"int64Value":"500"}""")));
        return Json(Series(PointEndingDaysBefore(0,
            """{"distributionValue":{"count":"1000","bucketOptions":{"explicitBuckets":{"bounds":"""
            + Bounds
            + """}},"bucketCounts":["100","200","300","200","100","50","40","10"]}}""")));
    }

    private static (CloudMonitoringObjectiveSource Source, MonitoringApi Api) Build(
        Func<HttpRequestMessage, HttpResponseMessage> answer,
        string? projectId = "movie-picker-test")
    {
        var api = new MonitoringApi(answer);
        var client = new HttpClient(api) { BaseAddress = CloudMonitoringObjectiveSource.MonitoringApi };
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [TelemetryExport.ProjectIdKey] = projectId })
            .Build();
        return (new CloudMonitoringObjectiveSource(client, configuration, NullLogger<CloudMonitoringObjectiveSource>.Instance), api);
    }

    [Fact]
    public async Task ReadDailyAsync_WithoutAProject_ReadsNothing()
    {
        var (source, api) = Build(Answer, projectId: null);

        Assert.Null(await source.ReadDailyAsync(End, 28, CancellationToken.None));
        Assert.Empty(api.Requests);
    }

    [Fact]
    public async Task ReadDailyAsync_SumsEachMetricOfTheProjectByDay()
    {
        var (source, api) = Build(Answer);

        await source.ReadDailyAsync(End, 28, CancellationToken.None);

        Assert.Equal(3, api.Requests.Count);
        Assert.All(api.Requests, request =>
        {
            Assert.Equal("/v3/projects/movie-picker-test/timeSeries", request.AbsolutePath);
            Assert.Equal("86400s", ParameterOf(request, "aggregation.alignmentPeriod"));
            Assert.Equal("ALIGN_DELTA", ParameterOf(request, "aggregation.perSeriesAligner"));
            Assert.Equal("REDUCE_SUM", ParameterOf(request, "aggregation.crossSeriesReducer"));
            Assert.Equal("2026-12-21T17:00:00Z", ParameterOf(request, "interval.endTime"));
            Assert.Equal("2026-11-23T17:00:00Z", ParameterOf(request, "interval.startTime"));
        });
        Assert.Contains(api.Requests, request => FilterOf(request) == "metric.type=\"logging.googleapis.com/user/api_user_request_latencies\" AND resource.type=\"cloud_run_revision\"");
    }

    [Fact]
    public async Task ReadDailyAsync_PlacesEachPointOnItsDayAndCountsTheGoodRequests()
    {
        var (source, _) = Build(Answer);

        var counts = await source.ReadDailyAsync(End, 28, CancellationToken.None);

        Assert.NotNull(counts);
        Assert.Equal(28, counts.Availability.Count);
        Assert.Equal(new ServiceObjectiveDay(1000, 997), counts.Availability[^1]);
        Assert.Equal(new ServiceObjectiveDay(500, 500), counts.Availability[^3]);
        Assert.Equal(new ServiceObjectiveDay(0, 0), counts.Availability[^2]);
        Assert.Equal(28, counts.Latency.Count);
        Assert.Equal(new ServiceObjectiveDay(1000, 950), counts.Latency[^1]);
    }

    [Fact]
    public async Task ReadDailyAsync_WithoutAnyPoint_ReportsEmptyDays()
    {
        var (source, _) = Build(_ => Json("{}"));

        var counts = await source.ReadDailyAsync(End, 28, CancellationToken.None);

        Assert.NotNull(counts);
        Assert.All(counts.Availability, day => Assert.Equal(new ServiceObjectiveDay(0, 0), day));
        Assert.All(counts.Latency, day => Assert.Equal(new ServiceObjectiveDay(0, 0), day));
    }

    [Fact]
    public async Task ReadDailyAsync_WhenCloudMonitoringRefuses_ReportsNothing()
    {
        var (source, _) = Build(_ => new HttpResponseMessage(HttpStatusCode.Forbidden));

        Assert.Null(await source.ReadDailyAsync(End, 28, CancellationToken.None));
    }

    [Fact]
    public async Task ReadDailyAsync_WhenTheAnswerIsNotJson_ReportsNothing()
    {
        var (source, _) = Build(_ => Json("<html>"));

        Assert.Null(await source.ReadDailyAsync(End, 28, CancellationToken.None));
    }
}
