namespace MoviePicker.Api.Domain.ServiceStatus;

public enum ServiceComponent
{
    Site,
    Api,
    Database,
}

public sealed record ServiceStatusSample(
    DateTimeOffset At,
    bool SiteUp,
    bool ApiUp,
    bool? DatabaseUp,
    int? ApiLatencyMs,
    string? Version);

public sealed record ServiceComponentDay(int MeasuredMinutes, int DownMinutes);

public sealed record ServiceStatusDay(
    DateOnly Date,
    ServiceComponentDay Site,
    ServiceComponentDay Api,
    ServiceComponentDay Database,
    int? MedianLatencyMs,
    IReadOnlyList<string> Versions);

public sealed record ServiceIncident(
    ServiceComponent Component,
    DateTimeOffset StartedAt,
    DateTimeOffset? EndedAt,
    int DurationMinutes,
    string? Version);

public sealed record ServiceStatusHistory(
    IReadOnlyList<ServiceStatusDay> Days,
    IReadOnlyList<ServiceIncident> Incidents);
