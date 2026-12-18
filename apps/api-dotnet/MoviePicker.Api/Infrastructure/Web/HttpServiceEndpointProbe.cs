using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed partial class HttpServiceEndpointProbe : IServiceEndpointProbe
{
    public const string HttpClientName = "service-status-probe";

    private const string DatabaseDependency = "mongodb";
    private const string DatabaseAnswers = "ok";
    private const string DatabaseDown = "unavailable";

    private static readonly SiteProbeResult SiteDown = new(false, null);
    private static readonly ApiProbeResult ApiDown = new(false, null, null);
    private static readonly JsonSerializerOptions ReportFormat = new(JsonSerializerDefaults.Web);

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;
    private readonly ILogger<HttpServiceEndpointProbe> _logger;

    public HttpServiceEndpointProbe(
        IHttpClientFactory httpClientFactory,
        IOptions<MoviePickerOptions> options,
        TimeProvider clock,
        ILogger<HttpServiceEndpointProbe> logger)
    {
        _httpClientFactory = httpClientFactory;
        _options = options.Value;
        _clock = clock;
        _logger = logger;
    }

    public async Task<SiteProbeResult> ProbeSiteAsync(CancellationToken ct = default)
    {
        var url = $"{_options.ResolvedWebBaseUrl()}/";
        try
        {
            using var response = await SendAsync(url, ct);
            var html = await response.Content.ReadAsStringAsync(ct);
            if (!response.IsSuccessStatusCode || !html.Contains("id=\"root\"", StringComparison.Ordinal))
            {
                _logger.LogWarning("Service status probe: {Url} did not serve the application shell ({Status})", url, (int)response.StatusCode);
                return SiteDown;
            }

            return new SiteProbeResult(true, VersionOf(html));
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Service status probe: {Url} did not answer", url);
            return SiteDown;
        }
    }

    public async Task<ApiProbeResult> ProbeApiAsync(CancellationToken ct = default)
    {
        var url = $"{_options.ResolvedApiBaseUrl()}/health/ready";
        var started = _clock.GetTimestamp();
        try
        {
            using var response = await SendAsync(url, ct);
            var body = await response.Content.ReadAsStringAsync(ct);
            var latencyMs = (int)Math.Round(_clock.GetElapsedTime(started).TotalMilliseconds);
            if (ReportOf(response, body) is not { } report)
            {
                _logger.LogWarning("Service status probe: {Url} did not answer a readiness report ({Status})", url, (int)response.StatusCode);
                return ApiDown;
            }

            return new ApiProbeResult(true, DatabaseStateOf(report), latencyMs);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
        {
            _logger.LogWarning(ex, "Service status probe: {Url} did not answer", url);
            return ApiDown;
        }
    }

    private async Task<HttpResponseMessage> SendAsync(string url, CancellationToken ct)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.CacheControl = new CacheControlHeaderValue { NoCache = true };
        return await _httpClientFactory.CreateClient(HttpClientName).SendAsync(request, ct);
    }

    private sealed record ProbedDependency(string? Name, string? Status);

    private sealed record ProbedReport(string? Status, IReadOnlyList<ProbedDependency>? Dependencies);

    private static ProbedReport? ReportOf(HttpResponseMessage response, string body)
    {
        if (response.Content.Headers.ContentType?.MediaType != "application/json")
            return null;

        try
        {
            var report = JsonSerializer.Deserialize<ProbedReport>(body, ReportFormat);
            return report is { Status: not null, Dependencies: not null } ? report : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static bool? DatabaseStateOf(ProbedReport report) =>
        report.Dependencies?.FirstOrDefault(dependency => dependency.Name == DatabaseDependency)?.Status switch
        {
            DatabaseAnswers => true,
            DatabaseDown => false,
            _ => null,
        };

    private static string? VersionOf(string html)
    {
        var match = VersionMeta().Match(html);
        return match.Success ? match.Groups["version"].Value : null;
    }

    [GeneratedRegex("""<meta name="version" content="(?<version>[0-9A-Za-z.\-]{1,20})"\s*/?>""", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex VersionMeta();
}
