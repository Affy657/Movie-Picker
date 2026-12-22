namespace MoviePicker.Api.Application.Ports;

public sealed record SiteProbeResult(bool Up, string? Version);

public sealed record ApiProbeResult(bool Up, bool? DatabaseUp, int? LatencyMs);

public interface IServiceEndpointProbe
{
    Task<SiteProbeResult> ProbeSiteAsync(CancellationToken ct = default);

    Task<ApiProbeResult> ProbeApiAsync(CancellationToken ct = default);
}
