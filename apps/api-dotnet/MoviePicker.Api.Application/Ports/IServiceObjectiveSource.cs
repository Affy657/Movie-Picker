using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Application.Ports;

public sealed record ServiceObjectiveCounts(
    IReadOnlyList<ServiceObjectiveDay> Availability,
    IReadOnlyList<ServiceObjectiveDay> Latency);

public interface IServiceObjectiveSource
{
    Task<ServiceObjectiveCounts?> ReadDailyAsync(DateTimeOffset end, int days, CancellationToken ct);
}
