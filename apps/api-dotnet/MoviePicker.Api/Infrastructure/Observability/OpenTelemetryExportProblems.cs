using System.Collections.Concurrent;
using System.Diagnostics.Tracing;
using System.Globalization;

namespace MoviePicker.Api.Infrastructure.Observability;

internal sealed partial class OpenTelemetryExportProblems(ILogger<OpenTelemetryExportProblems> logger, TimeProvider clock)
    : IHostedService, IDisposable
{
    internal const string ExporterEventSourceName = "OpenTelemetry-Exporter-OpenTelemetryProtocol";

    internal static readonly TimeSpan QuietPeriod = TimeSpan.FromMinutes(10);

    private readonly ConcurrentDictionary<int, DateTimeOffset> _lastReported = new();
    private ExporterEvents? _events;

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _events ??= new ExporterEvents(Report);
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken)
    {
        Dispose();
        return Task.CompletedTask;
    }

    public void Dispose()
    {
        _events?.Dispose();
        _events = null;
    }

    private void Report(EventWrittenEventArgs written)
    {
        var now = clock.GetUtcNow();
        if (_lastReported.TryGetValue(written.EventId, out var last) && now - last < QuietPeriod)
            return;
        _lastReported[written.EventId] = now;
        LogExportProblem(written.EventName ?? written.EventId.ToString(CultureInfo.InvariantCulture), Describe(written));
    }

    private static string Describe(EventWrittenEventArgs written)
    {
        var payload = written.Payload?.ToArray() ?? [];
        return written.Message is { Length: > 0 } message
            ? string.Format(CultureInfo.InvariantCulture, message, payload)
            : string.Join(", ", payload);
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "OpenTelemetry could not export the telemetry ({EventName}): {Detail}")]
    private partial void LogExportProblem(string eventName, string detail);

    private sealed class ExporterEvents(Action<EventWrittenEventArgs> report) : EventListener
    {
        protected override void OnEventSourceCreated(EventSource eventSource)
        {
            if (eventSource.Name == ExporterEventSourceName)
                EnableEvents(eventSource, EventLevel.Warning);
        }

        protected override void OnEventWritten(EventWrittenEventArgs eventData)
        {
            if (eventData.Level <= EventLevel.Warning)
                report(eventData);
        }
    }
}
