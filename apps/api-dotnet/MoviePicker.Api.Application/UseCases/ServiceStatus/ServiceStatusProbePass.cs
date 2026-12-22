using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;

namespace MoviePicker.Api.Application.UseCases.ServiceStatus;

public interface IServiceStatusProbePass
{
    Task<ServiceStatusProbePassResult> RunAsync(CancellationToken ct = default);
}

public sealed record ServiceStatusProbePassResult(bool SiteUp, bool ApiUp, bool? DatabaseUp);

public sealed class ServiceStatusProbePass : IServiceStatusProbePass
{
    private readonly IServiceEndpointProbe _probe;
    private readonly IServiceStatusRepository _repository;
    private readonly TimeProvider _clock;

    public ServiceStatusProbePass(IServiceEndpointProbe probe, IServiceStatusRepository repository, TimeProvider clock)
    {
        _probe = probe;
        _repository = repository;
        _clock = clock;
    }

    public async Task<ServiceStatusProbePassResult> RunAsync(CancellationToken ct = default)
    {
        var at = _clock.GetUtcNow();
        var siteProbe = _probe.ProbeSiteAsync(ct);
        var apiProbe = _probe.ProbeApiAsync(ct);
        var site = await siteProbe;
        var api = await apiProbe;

        await _repository.RecordAsync(
            new ServiceStatusSample(at, site.Up, api.Up, api.DatabaseUp, api.LatencyMs, site.Version),
            ct);
        return new ServiceStatusProbePassResult(site.Up, api.Up, api.DatabaseUp);
    }
}
