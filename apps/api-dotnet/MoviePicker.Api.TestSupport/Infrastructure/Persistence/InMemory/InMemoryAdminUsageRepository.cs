using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAdminUsageRepository : IAdminUsageRepository
{
    public AdminUsageSource Source { get; set; } = new();

    public AdminUsagePeriod? LastPeriod { get; private set; }

    public Task<AdminUsageSource> ReadAsync(AdminUsagePeriod period, DateTimeOffset now, CancellationToken ct = default)
    {
        LastPeriod = period;
        return Task.FromResult(Source);
    }
}
