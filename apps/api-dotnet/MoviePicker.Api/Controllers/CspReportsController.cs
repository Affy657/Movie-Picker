using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.UseCases.CspReports;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/csp-reports")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class CspReportsController : ControllerBase
{
    public const int MaxReportBytes = 512 * 1024;

    [HttpPost]
    [EndpointSummary("Receive the content security policy violations a browser reports")]
    [EnableRateLimiting(RateLimitingExtensions.CspReportPolicy)]
    [SharedRateLimit(RateLimitingExtensions.CspReportCeilingPolicy)]
    [SharedRateLimit(RateLimitingExtensions.CspReportPolicy)]
    [RequestSizeLimit(MaxReportBytes)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Receive(
        [FromServices] IReceiveCspReportHandler handler,
        CancellationToken ct)
    {
        using var reader = new StreamReader(Request.Body);
        handler.Handle(await reader.ReadToEndAsync(ct));
        return NoContent();
    }
}
