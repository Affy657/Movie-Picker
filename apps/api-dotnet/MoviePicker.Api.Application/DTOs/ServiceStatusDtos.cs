using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Application.DTOs;

public sealed class ServiceStatusHistoryResponse
{
    public IReadOnlyList<ServiceStatusDayResponse> Days { get; init; } = [];

    public IReadOnlyList<ServiceIncidentResponse> Incidents { get; init; } = [];
}

public sealed class ServiceStatusDayResponse
{
    public DateOnly Date { get; init; }

    public required ServiceComponentDayResponse Site { get; init; }

    public required ServiceComponentDayResponse Api { get; init; }

    public required ServiceComponentDayResponse Database { get; init; }

    public int? MedianLatencyMs { get; init; }

    public IReadOnlyList<string> Versions { get; init; } = [];
}

public sealed class ServiceComponentDayResponse
{
    public int MeasuredMinutes { get; init; }

    public int DownMinutes { get; init; }
}

public sealed class ServiceIncidentResponse
{
    public ServiceComponent Component { get; init; }

    public DateTimeOffset StartedAt { get; init; }

    public DateTimeOffset? EndedAt { get; init; }

    public int DurationMinutes { get; init; }

    public string? Version { get; init; }
}

public sealed class ServiceObjectivesResponse
{
    public int WindowDays { get; init; }

    public IReadOnlyList<ServiceObjectiveResponse> Objectives { get; init; } = [];
}

public sealed class ServiceObjectiveResponse
{
    public ServiceObjectiveKind Kind { get; init; }

    public double Goal { get; init; }

    public int? ThresholdMs { get; init; }

    public double Measured { get; init; }

    public double BudgetRemaining { get; init; }

    public IReadOnlyList<double?> BudgetRemainingByDay { get; init; } = [];
}
