using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.WebUtilities;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Infrastructure.Observability;

internal sealed partial class CloudMonitoringObjectiveSource(
    HttpClient client,
    IConfiguration configuration,
    ILogger<CloudMonitoringObjectiveSource> logger) : IServiceObjectiveSource
{
    internal static readonly Uri MonitoringApi = new("https://monitoring.googleapis.com/");

    internal static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(5);

    private const string RequestsMetric = "api_user_requests";
    private const string ServerErrorsMetric = "api_user_server_errors";
    private const string LatenciesMetric = "api_user_request_latencies";
    private const string TimestampFormat = "yyyy-MM-dd'T'HH:mm:ss'Z'";

    private static readonly TimeSpan Day = TimeSpan.FromDays(1);
    private static readonly double LatencyThresholdSeconds = ServiceObjectiveBudget.LatencyThresholdMs / 1000.0;

    private readonly string? _projectId = TelemetryExport.ProjectIdOf(configuration);

    public async Task<ServiceObjectiveCounts?> ReadDailyAsync(DateTimeOffset end, int days, CancellationToken ct)
    {
        if (_projectId is not { } projectId)
            return null;
        try
        {
            var requests = ReadAsync(projectId, RequestsMetric, end, days, ct);
            var errors = ReadAsync(projectId, ServerErrorsMetric, end, days, ct);
            var latencies = ReadAsync(projectId, LatenciesMetric, end, days, ct);
            await Task.WhenAll(requests, errors, latencies).ConfigureAwait(false);
            var requestsByDay = Daily(await requests, end, days, CountOf);
            var errorsByDay = Daily(await errors, end, days, CountOf);
            var availability = requestsByDay
                .Zip(errorsByDay, (served, failed) => new ServiceObjectiveDay(served.Requests, served.Requests - failed.Requests))
                .ToArray();
            return new ServiceObjectiveCounts(availability, Daily(await latencies, end, days, LatencyOf));
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException)
        {
            LogUnreadable(logger, ex);
            return null;
        }
    }

    private async Task<TimeSeriesPage> ReadAsync(string projectId, string metric, DateTimeOffset end, int days, CancellationToken ct)
    {
        var path = QueryHelpers.AddQueryString($"v3/projects/{Uri.EscapeDataString(projectId)}/timeSeries", new Dictionary<string, string?>
        {
            ["filter"] = $"metric.type=\"logging.googleapis.com/user/{metric}\" AND resource.type=\"cloud_run_revision\"",
            ["interval.startTime"] = TimestampOf(end - Day * days),
            ["interval.endTime"] = TimestampOf(end),
            ["aggregation.alignmentPeriod"] = $"{(int)Day.TotalSeconds}s",
            ["aggregation.perSeriesAligner"] = "ALIGN_DELTA",
            ["aggregation.crossSeriesReducer"] = "REDUCE_SUM",
        });
        using var response = await client.GetAsync(new Uri(path, UriKind.Relative), ct).ConfigureAwait(false);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<TimeSeriesPage>(ct).ConfigureAwait(false) ?? new TimeSeriesPage(null);
    }

    private static string TimestampOf(DateTimeOffset instant) =>
        instant.UtcDateTime.ToString(TimestampFormat, CultureInfo.InvariantCulture);

    private static ServiceObjectiveDay[] Daily(
        TimeSeriesPage page,
        DateTimeOffset end,
        int days,
        Func<PointValue, ServiceObjectiveDay> measure)
    {
        var daily = Enumerable.Repeat(new ServiceObjectiveDay(0, 0), days).ToArray();
        foreach (var point in (page.TimeSeries ?? []).SelectMany(series => series.Points ?? []))
        {
            var index = days - 1 - (int)Math.Round((end - point.Interval.EndTime) / Day);
            if (index < 0 || index >= days)
                continue;
            var measured = measure(point.Value);
            daily[index] = new ServiceObjectiveDay(
                daily[index].Requests + measured.Requests,
                daily[index].GoodRequests + measured.GoodRequests);
        }
        return daily;
    }

    private static ServiceObjectiveDay CountOf(PointValue value) =>
        new(value.Int64Value ?? 0, value.Int64Value ?? 0);

    private static ServiceObjectiveDay LatencyOf(PointValue value)
    {
        if (value.DistributionValue is not { } distribution)
            return new ServiceObjectiveDay(0, 0);
        var bounds = distribution.BucketOptions?.ExplicitBuckets?.Bounds ?? [];
        var counts = distribution.BucketCounts ?? [];
        long fastEnough = 0;
        for (var bucket = 0; bucket < counts.Count && bucket < bounds.Count && bounds[bucket] <= LatencyThresholdSeconds; bucket++)
            fastEnough += counts[bucket];
        return new ServiceObjectiveDay(distribution.Count, fastEnough);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Cloud Monitoring could not be read for the service level objectives")]
    private static partial void LogUnreadable(ILogger logger, Exception exception);

    private sealed record TimeSeriesPage(IReadOnlyList<TimeSeries>? TimeSeries);

    private sealed record TimeSeries(IReadOnlyList<Point>? Points);

    private sealed record Point(PointInterval Interval, PointValue Value);

    private sealed record PointInterval(DateTimeOffset EndTime);

    private sealed record PointValue(long? Int64Value, Distribution? DistributionValue);

    private sealed record Distribution(long Count, BucketOptions? BucketOptions, IReadOnlyList<long>? BucketCounts);

    private sealed record BucketOptions(ExplicitBuckets? ExplicitBuckets);

    private sealed record ExplicitBuckets(IReadOnlyList<double>? Bounds);
}
