using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IGetAdminUsageHandler
{
    Task<AdminUsageResponse> HandleAsync(int days, CancellationToken ct = default);
}

public sealed class GetAdminUsageHandler : IGetAdminUsageHandler
{
    private readonly IAdminUsageRepository _usage;
    private readonly TimeProvider _clock;

    public GetAdminUsageHandler(IAdminUsageRepository usage, TimeProvider clock)
    {
        _usage = usage;
        _clock = clock;
    }

    public async Task<AdminUsageResponse> HandleAsync(int days, CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        var period = AdminUsagePeriod.LastDays(days, now);
        var source = await _usage.ReadAsync(period, now, ct);
        return new AdminUsageResponse
        {
            Since = period.Since,
            Until = period.Until,
            Days = days,
            HasCounts = source.Counts.Count > 0,
            Accounts = new AdminAccountsFigures { Total = source.AccountsTotal, CreatedInPeriod = source.AccountsCreated },
            Members = new AdminMembersFigures
            {
                ActiveInPeriod = source.Members.Active,
                CreatedInPeriod = source.Members.Created,
                CreatedInPreviousPeriod = source.Previous.MembersCreated
            },
            Events = new AdminEventsFigures
            {
                CreatedInPeriod = source.EventsCreated,
                CreatedInPreviousPeriod = source.Previous.EventsCreated,
                FinishedInPeriod = source.EventsFinished
            },
            Arrivals = new AdminPeopleFigures
            {
                Count = source.Arrivals,
                PreviousCount = source.Previous.Arrivals,
                People = source.ArrivingPeople
            },
            Ratings = new AdminPeopleFigures
            {
                Count = source.Ratings,
                PreviousCount = source.Previous.Ratings,
                People = source.Raters
            },
            Funnel = UsageFunnel.From(source.Counts).Select(AdminFunnelStepResponse.From).ToList()
        };
    }
}
