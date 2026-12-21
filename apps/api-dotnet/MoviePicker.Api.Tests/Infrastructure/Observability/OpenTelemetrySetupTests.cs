using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Infrastructure.Observability;
using OpenTelemetry;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Trace;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Observability;

[Collection(ActivityListenerCollection.Name)]
public sealed class OpenTelemetrySetupTests
{
    private static IConfiguration ConfigurationOf(params (string Key, string Value)[] values) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values.Select(v => new KeyValuePair<string, string?>(v.Key, v.Value)))
            .Build();

    private static ServiceProvider Build(IConfiguration configuration)
    {
        var services = new ServiceCollection();
        services.AddSingleton(configuration);
        services.AddLogging();
        services.AddMoviePickerOpenTelemetry(configuration);
        return services.BuildServiceProvider();
    }

    [Fact]
    public void Without_A_Google_Project_NothingIsCollectedNorExported()
    {
        using var provider = Build(ConfigurationOf());

        Assert.Null(provider.GetService<TracerProvider>());
        Assert.Null(provider.GetService<MeterProvider>());
    }

    [Fact]
    public void With_A_Google_Project_TracesAndMetricsDescribeTheRevision()
    {
        using var provider = Build(ConfigurationOf(
            (TelemetryExport.ProjectIdKey, "movie-picker-test"),
            (TelemetryExport.ServiceVersionKey, "abc1234")));

        var tracer = provider.GetRequiredService<TracerProvider>();
        Assert.NotNull(provider.GetRequiredService<MeterProvider>());
        var attributes = tracer.GetResource().Attributes.ToDictionary(a => a.Key, a => a.Value);
        Assert.Equal("movie-picker-test", attributes["gcp.project_id"]);
        Assert.Equal("movie-picker-api", attributes["service.name"]);
        Assert.Equal("abc1234", attributes["service.version"]);
        Assert.False(string.IsNullOrWhiteSpace(attributes["service.instance.id"] as string));
    }

    [Fact]
    public void With_A_Collector_TracesMetricsAndLogsKeepTheNameItGives()
    {
        using var provider = Build(ConfigurationOf(
            (OpenTelemetrySetup.CollectorEndpointKey, "http://localhost:4317"),
            ("OTEL_SERVICE_NAME", "api"),
            ("OTEL_RESOURCE_ATTRIBUTES", "service.instance.id=abcd")));

        var tracer = provider.GetRequiredService<TracerProvider>();
        Assert.NotNull(provider.GetRequiredService<MeterProvider>());
        Assert.NotNull(provider.GetRequiredService<LoggerProvider>());
        var attributes = tracer.GetResource().Attributes.ToDictionary(a => a.Key, a => a.Value);
        Assert.Equal("api", attributes["service.name"]);
        Assert.Equal("abcd", attributes["service.instance.id"]);
    }

    [Fact]
    public void With_A_CollectorAndAGoogleProject_TheCollectorWins()
    {
        using var provider = Build(ConfigurationOf(
            (OpenTelemetrySetup.CollectorEndpointKey, "http://localhost:4317"),
            (TelemetryExport.ProjectIdKey, "movie-picker-test")));

        var attributes = provider.GetRequiredService<TracerProvider>().GetResource().Attributes;
        Assert.DoesNotContain(attributes, a => a.Key == "gcp.project_id");
    }

    [Fact]
    public void With_A_Google_Project_LogsStayInTheConsole()
    {
        using var provider = Build(ConfigurationOf((TelemetryExport.ProjectIdKey, "movie-picker-test")));

        Assert.Null(provider.GetService<LoggerProvider>());
    }

    [Theory]
    [InlineData(null, 0.1)]
    [InlineData("1", 1.0)]
    [InlineData("0.25", 0.25)]
    [InlineData("2", 1.0)]
    [InlineData("-1", 0.0)]
    [InlineData("half", 0.1)]
    public void TraceSampleRatio_ComesFromTheStandardVariableWithinBounds(string? configured, double expected)
    {
        var values = configured is null
            ? new[] { (TelemetryExport.ProjectIdKey, "p") }
            : new[] { (TelemetryExport.ProjectIdKey, "p"), (TelemetryExport.TraceSampleRatioKey, configured) };

        var export = TelemetryExport.From(ConfigurationOf(values));

        Assert.NotNull(export);
        Assert.Equal(expected, export.TraceSampleRatio);
    }

    [Fact]
    public void RequestDurationBuckets_StayFewAndSplitAtTheLatencyObjective()
    {
        var boundaries = OpenTelemetrySetup.RequestDurationBoundariesSeconds;

        Assert.Contains(OpenTelemetrySetup.LatencyObjectiveSeconds, boundaries);
        Assert.True(boundaries.Length <= 8);
        Assert.Equal(boundaries.Order().ToArray(), boundaries);
    }

    [Theory]
    [InlineData("/health", false)]
    [InlineData("/health/ready", false)]
    [InlineData("/api/v1/events/slug/soiree", true)]
    [InlineData("/", true)]
    public void IsTraced_LeavesTheProbesOut(string path, bool traced)
    {
        var context = new DefaultHttpContext();
        context.Request.Path = path;

        Assert.Equal(traced, OpenTelemetrySetup.IsTraced(context));
    }
}
