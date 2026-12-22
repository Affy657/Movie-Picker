using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Application.UseCases.ServiceStatus;

public interface IGetServiceStatusHistoryHandler
{
    Task<ServiceStatusHistoryResponse> HandleAsync(CancellationToken ct = default);
}

public sealed class GetServiceStatusHistoryHandler : IGetServiceStatusHistoryHandler
{
    public static readonly TimeSpan KeptFor = TimeSpan.FromMinutes(1);

    private const string CacheKey = "service-status-history-v1";

    private readonly IServiceStatusRepository _repository;
    private readonly SharedCacheReadThrough _cache;
    private readonly TimeProvider _clock;

    public GetServiceStatusHistoryHandler(IServiceStatusRepository repository, SharedCacheReadThrough cache, TimeProvider clock)
    {
        _repository = repository;
        _cache = cache;
        _clock = clock;
    }

    public Task<ServiceStatusHistoryResponse> HandleAsync(CancellationToken ct = default) =>
        _cache.GetOrLoadAsync(CacheKey, KeptFor, LoadAsync, shareAcrossInstances: false, ct: ct);

    private async Task<ServiceStatusHistoryResponse> LoadAsync(CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        var samples = await _repository.ListSinceAsync(ServiceStatusHistoryBuilder.WindowStart(now), ct).ConfigureAwait(false);
        var history = ServiceStatusHistoryBuilder.Build(samples, now);
        return new ServiceStatusHistoryResponse
        {
            Days = [.. history.Days.Select(ToResponse)],
            Incidents = [.. history.Incidents.Select(ToResponse)],
        };
    }

    private static ServiceStatusDayResponse ToResponse(ServiceStatusDay day) => new()
    {
        Date = day.Date,
        Site = ToResponse(day.Site),
        Api = ToResponse(day.Api),
        Database = ToResponse(day.Database),
        MedianLatencyMs = day.MedianLatencyMs,
        Versions = day.Versions,
    };

    private static ServiceComponentDayResponse ToResponse(ServiceComponentDay day) => new()
    {
        MeasuredMinutes = day.MeasuredMinutes,
        DownMinutes = day.DownMinutes,
    };

    private static ServiceIncidentResponse ToResponse(ServiceIncident incident) => new()
    {
        Component = incident.Component,
        StartedAt = incident.StartedAt,
        EndedAt = incident.EndedAt,
        DurationMinutes = incident.DurationMinutes,
        Version = incident.Version,
    };
}
