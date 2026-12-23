using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.Ports;

public interface IAdminUsageRepository
{
    Task<AdminUsageSource> ReadAsync(AdminUsagePeriod period, DateTimeOffset now, CancellationToken ct = default);
}

public sealed record AdminUsageSource
{
    public IReadOnlyList<UsageCountTotal> Counts { get; init; } = [];
    public long AccountsTotal { get; init; }
    public long AccountsCreated { get; init; }
    public AdminUsageMembers Members { get; init; } = new(Active: 0, Created: 0);
    public AdminUsagePrevious Previous { get; init; } = new(MembersCreated: 0, EventsCreated: 0, Arrivals: 0, Ratings: 0);
    public long EventsCreated { get; init; }
    public long EventsFinished { get; init; }
    public long Arrivals { get; init; }
    public long ArrivingPeople { get; init; }
    public long Ratings { get; init; }
    public long Raters { get; init; }
}

public sealed record AdminUsageMembers(long Active, long Created);

public sealed record AdminUsagePrevious(long MembersCreated, long EventsCreated, long Arrivals, long Ratings);
