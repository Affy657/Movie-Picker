using System.Globalization;

namespace MoviePicker.Api.Infrastructure.Observability;

internal sealed record TelemetryExport(string ProjectId, double TraceSampleRatio, string? ServiceVersion, string InstanceId)
{
    internal const string ProjectIdKey = "GOOGLE_CLOUD_PROJECT";
    internal const string TraceSampleRatioKey = "OTEL_TRACES_SAMPLER_ARG";
    internal const string ServiceVersionKey = "SENTRY_RELEASE";
    internal const string RevisionKey = "K_REVISION";
    internal const double DefaultTraceSampleRatio = 0.1;

    internal static TelemetryExport? From(IConfiguration configuration)
    {
        var projectId = configuration[ProjectIdKey];
        if (string.IsNullOrWhiteSpace(projectId))
            return null;
        var revision = configuration[RevisionKey];
        var instance = Guid.NewGuid().ToString("N");
        return new TelemetryExport(
            projectId.Trim(),
            SampleRatioOf(configuration[TraceSampleRatioKey]),
            configuration[ServiceVersionKey],
            string.IsNullOrWhiteSpace(revision) ? instance : $"{revision}-{instance}");
    }

    internal static string? ProjectIdOf(IConfiguration configuration)
    {
        var projectId = configuration[ProjectIdKey];
        return string.IsNullOrWhiteSpace(projectId) ? null : projectId.Trim();
    }

    private static double SampleRatioOf(string? configured) =>
        double.TryParse(configured, NumberStyles.Float, CultureInfo.InvariantCulture, out var ratio) && !double.IsNaN(ratio)
            ? Math.Clamp(ratio, 0, 1)
            : DefaultTraceSampleRatio;
}
