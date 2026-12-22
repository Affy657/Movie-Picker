using Microsoft.Extensions.DependencyInjection.Extensions;
using MongoDB.Driver;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Observability;
using OpenTelemetry.Exporter;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace MoviePicker.Api.Infrastructure.Observability;

internal static class OpenTelemetrySetup
{
    internal const string ServiceName = "movie-picker-api";
    internal const string CollectorEndpointKey = "OTEL_EXPORTER_OTLP_ENDPOINT";
    internal const double LatencyObjectiveSeconds = 0.5;

    internal static readonly double[] RequestDurationBoundariesSeconds = [0.05, 0.1, 0.25, LatencyObjectiveSeconds, 1, 2.5, 10];

    private const string TelemetryEndpoint = "https://telemetry.googleapis.com";
    private const string RuntimeMeterName = "System.Runtime";
    private const string ServerRequestDuration = "http.server.request.duration";
    private const string ClientRequestDuration = "http.client.request.duration";
    private const int MetricExportIntervalMilliseconds = 60_000;
    private const int ExportTimeoutMilliseconds = 10_000;

    private static readonly PathString HealthPath = new("/health");

    internal static IServiceCollection AddMoviePickerOpenTelemetry(this IServiceCollection services, IConfiguration configuration)
    {
        if (!string.IsNullOrWhiteSpace(configuration[CollectorEndpointKey]))
            return services.AddCollectorExport();
        return TelemetryExport.From(configuration) is { } export ? services.AddGoogleExport(export) : services;
    }

    private static IServiceCollection AddCollectorExport(this IServiceCollection services)
    {
        services.AddOpenTelemetry()
            .WithTracing(tracing => tracing.Instrument().AddOtlpExporter())
            .WithMetrics(metrics => metrics.Instrument().AddOtlpExporter())
            .WithLogging(logging => logging.AddOtlpExporter(), options => options.IncludeFormattedMessage = true);
        return services;
    }

    private static IServiceCollection AddGoogleExport(this IServiceCollection services, TelemetryExport export)
    {
        services.TryAddSingleton(TimeProvider.System);
        services.AddHostedService<OpenTelemetryExportProblems>();
        services.AddOpenTelemetry()
            .ConfigureResource(resource => resource
                .AddService(ServiceName, serviceVersion: export.ServiceVersion, serviceInstanceId: export.InstanceId)
                .AddAttributes([new KeyValuePair<string, object>("gcp.project_id", export.ProjectId)]))
            .WithTracing(tracing => tracing
                .SetSampler(new TraceIdRatioBasedSampler(export.TraceSampleRatio))
                .Instrument()
                .AddOtlpExporter(options => SendToGoogle(options, "v1/traces", GoogleClient)))
            .WithMetrics(metrics => metrics
                .Instrument()
                .AddOtlpExporter((options, reader) =>
                {
                    SendToGoogle(options, "v1/metrics", GoogleMetricsClient);
                    reader.PeriodicExportingMetricReaderOptions.ExportIntervalMilliseconds = MetricExportIntervalMilliseconds;
                }));
        return services;
    }

    private static TracerProviderBuilder Instrument(this TracerProviderBuilder tracing) => tracing
        .AddAspNetCoreInstrumentation(options => options.Filter = IsTraced)
        .AddHttpClientInstrumentation(options => options.FilterHttpRequestMessage = IsTracedCall)
        .AddSource(MongoTelemetry.ActivitySourceName, CacheTelemetry.ActivitySourceName);

    private static MeterProviderBuilder Instrument(this MeterProviderBuilder metrics) => metrics
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddMeter(ApiMetrics.MeterName, RuntimeMeterName)
        .AddView(ServerRequestDuration, new ExplicitBucketHistogramConfiguration { Boundaries = RequestDurationBoundariesSeconds })
        .AddView(ClientRequestDuration, new ExplicitBucketHistogramConfiguration { Boundaries = RequestDurationBoundariesSeconds });

    internal static bool IsTraced(HttpContext context) => !context.Request.Path.StartsWithSegments(HealthPath);

    private static bool IsTracedCall(HttpRequestMessage request) =>
        request.RequestUri?.Host != GoogleMetadataAccessTokenHandler.MetadataHost;

    internal static HttpClient GoogleClient(HttpMessageHandler network) => WithExportTimeout(Signed(network));

    internal static HttpClient GoogleMetricsClient(HttpMessageHandler network) =>
        WithExportTimeout(new OtlpMetricsBatchingHandler { InnerHandler = Signed(network) });

    private static HttpClient WithExportTimeout(HttpMessageHandler handler) => new(handler)
    {
        Timeout = TimeSpan.FromMilliseconds(ExportTimeoutMilliseconds),
    };

    private static GoogleMetadataAccessTokenHandler Signed(HttpMessageHandler network) =>
        new(TimeProvider.System) { InnerHandler = network };

    private static void SendToGoogle(OtlpExporterOptions options, string signalPath, Func<HttpMessageHandler, HttpClient> client)
    {
        options.Endpoint = new Uri($"{TelemetryEndpoint}/{signalPath}");
        options.Protocol = OtlpExportProtocol.HttpProtobuf;
        options.TimeoutMilliseconds = ExportTimeoutMilliseconds;
        options.HttpClientFactory = () => client(new SocketsHttpHandler());
    }
}
