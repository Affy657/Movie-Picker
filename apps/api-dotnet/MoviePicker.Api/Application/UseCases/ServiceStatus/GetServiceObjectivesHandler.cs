using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Application.UseCases.ServiceStatus;

public interface IGetServiceObjectivesHandler
{
    Task<ServiceObjectivesResponse> HandleAsync(CancellationToken ct = default);
}

public sealed class GetServiceObjectivesHandler : IGetServiceObjectivesHandler
{
    public static readonly TimeSpan KeptFor = TimeSpan.FromMinutes(5);

    private const string CacheKey = "service-objectives-v1";

    private readonly IServiceObjectiveSource _source;
    private readonly SharedCacheReadThrough _cache;
    private readonly TimeProvider _clock;

    public GetServiceObjectivesHandler(IServiceObjectiveSource source, SharedCacheReadThrough cache, TimeProvider clock)
    {
        _source = source;
        _cache = cache;
        _clock = clock;
    }

    public Task<ServiceObjectivesResponse> HandleAsync(CancellationToken ct = default) =>
        _cache.GetOrLoadCheckedAsync(CacheKey, KeptFor, LoadAsync, ct: ct);

    private async Task<CacheLoad<ServiceObjectivesResponse>> LoadAsync(CancellationToken ct)
    {
        var counts = await _source
            .ReadDailyAsync(_clock.GetUtcNow(), ServiceObjectiveBudget.WindowDays, ct)
            .ConfigureAwait(false);
        if (counts is null)
            return new CacheLoad<ServiceObjectivesResponse>(
                new ServiceObjectivesResponse { WindowDays = ServiceObjectiveBudget.WindowDays },
                IsComplete: false);
        ServiceObjectiveResponse?[] objectives =
        [
            ToResponse(ServiceObjectiveKind.Availability, ServiceObjectiveBudget.AvailabilityGoal, null, counts.Availability),
            ToResponse(ServiceObjectiveKind.Latency, ServiceObjectiveBudget.LatencyGoal, ServiceObjectiveBudget.LatencyThresholdMs, counts.Latency),
        ];
        return new CacheLoad<ServiceObjectivesResponse>(
            new ServiceObjectivesResponse
            {
                WindowDays = ServiceObjectiveBudget.WindowDays,
                Objectives = [.. objectives.OfType<ServiceObjectiveResponse>()],
            },
            IsComplete: true);
    }

    private static ServiceObjectiveResponse? ToResponse(
        ServiceObjectiveKind kind,
        double goal,
        int? thresholdMs,
        IReadOnlyList<ServiceObjectiveDay> days) =>
        ServiceObjectiveBudget.Report(goal, days) is { } report
            ? new ServiceObjectiveResponse
            {
                Kind = kind,
                Goal = goal,
                ThresholdMs = thresholdMs,
                Measured = report.Measured,
                BudgetRemaining = report.BudgetRemaining,
                BudgetRemainingByDay = report.BudgetRemainingByDay,
            }
            : null;
}
