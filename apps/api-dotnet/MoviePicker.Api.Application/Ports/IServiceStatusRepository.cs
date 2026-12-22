using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Application.Ports;

public interface IServiceStatusRepository
{
    Task RecordAsync(ServiceStatusSample sample, CancellationToken ct = default);

    Task<IReadOnlyList<ServiceStatusSample>> ListSinceAsync(DateTimeOffset since, CancellationToken ct = default);
}
