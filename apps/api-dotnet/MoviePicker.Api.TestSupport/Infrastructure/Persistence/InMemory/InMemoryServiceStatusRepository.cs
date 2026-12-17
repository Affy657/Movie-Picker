using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryServiceStatusRepository : IServiceStatusRepository
{
    private readonly Lock _gate = new();
    private readonly List<ServiceStatusSample> _samples = [];

    public Task RecordAsync(ServiceStatusSample sample, CancellationToken ct = default)
    {
        lock (_gate)
            _samples.Add(sample);

        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<ServiceStatusSample>> ListSinceAsync(DateTimeOffset since, CancellationToken ct = default)
    {
        lock (_gate)
        {
            IReadOnlyList<ServiceStatusSample> found = [.. _samples.Where(sample => sample.At >= since).OrderBy(sample => sample.At)];
            return Task.FromResult(found);
        }
    }
}
