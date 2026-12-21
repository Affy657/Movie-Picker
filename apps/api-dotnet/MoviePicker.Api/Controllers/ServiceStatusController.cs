using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Net.Http.Headers;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.ServiceStatus;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/status")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class ServiceStatusController : ControllerBase
{
    private const string BrowserCacheControl = "public, max-age=60";

    private const string ObjectivesBrowserCacheControl = "public, max-age=300";

    [HttpGet("history")]
    [EndpointSummary("Availability, latency and incidents of the last 90 days")]
    [EnableRateLimiting(RateLimitingExtensions.ServiceStatusHistoryPolicy)]
    [ProducesResponseType(typeof(ServiceStatusHistoryResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetHistory(
        [FromServices] IGetServiceStatusHistoryHandler handler,
        CancellationToken ct)
    {
        var history = await handler.HandleAsync(ct);
        Response.Headers[HeaderNames.CacheControl] = BrowserCacheControl;
        return Ok(history);
    }

    [HttpGet("objectives")]
    [EndpointSummary("Service level objectives of the last 28 days and the error budget they leave")]
    [EnableRateLimiting(RateLimitingExtensions.ServiceStatusHistoryPolicy)]
    [ProducesResponseType(typeof(ServiceObjectivesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetObjectives(
        [FromServices] IGetServiceObjectivesHandler handler,
        CancellationToken ct)
    {
        var objectives = await handler.HandleAsync(ct);
        Response.Headers[HeaderNames.CacheControl] = ObjectivesBrowserCacheControl;
        return Ok(objectives);
    }
}
