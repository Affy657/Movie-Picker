using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Tags("Letterboxd")]
[Route(ApiRoutePrefix.V1 + "/users/me/letterboxd-import")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status429TooManyRequests)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class LetterboxdImportController : ControllerBase
{
    [HttpGet]
    [EndpointSummary("Get the progress or the result of the user's last Letterboxd imports")]
    [EnableRateLimiting(RateLimitingExtensions.LetterboxdImportProgressPolicy)]
    [ProducesResponseType(typeof(LetterboxdImportsResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> Get(
        [FromServices] IGetLetterboxdImportsHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct) =>
        Ok(await handler.HandleAsync(userId, ct));

    [HttpPost("sync")]
    [EndpointSummary("Start the background sync of a public Letterboxd profile")]
    [EnableRateLimiting(RateLimitingExtensions.LetterboxdImportPolicy)]
    [SharedRateLimit(RateLimitingExtensions.LetterboxdImportPolicy)]
    [ProducesResponseType(typeof(LetterboxdImportStartResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(LetterboxdImportStartResponse), StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> StartSync(
        [FromServices] IStartLetterboxdSyncHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct,
        [FromQuery] bool automatic = false)
    {
        var started = await handler.HandleAsync(userId, automatic, ct);
        return started.Skipped ? Ok(started) : Accepted(started);
    }

    [HttpPost("export")]
    [EndpointSummary("Start the background import of the films read from a Letterboxd export")]
    [RequestSizeLimit(RequestBodyLimits.AttachmentsBytes)]
    [EnableRateLimiting(RateLimitingExtensions.LetterboxdImportPolicy)]
    [SharedRateLimit(RateLimitingExtensions.LetterboxdImportPolicy)]
    [ProducesResponseType(typeof(LetterboxdImportStartResponse), StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> StartExport(
        [FromBody] LetterboxdExportStartRequest request,
        [FromServices] IStartLetterboxdExportImportHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct) =>
        Accepted(await handler.HandleAsync(userId, request, ct));
}
