using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.NightRecap;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/recaps")]
public sealed class RecapsController : ControllerBase
{
    [HttpGet("{recapSlug}")]
    [EndpointSummary("Get the recap of a finished movie night")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.NightRecapPolicy)]
    [ProducesResponseType(typeof(NightRecapResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Get(
        string recapSlug,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IGetNightRecapHandler handler,
        CancellationToken ct) =>
        Ok(await handler.HandleAsync(recapSlug, interfaceLanguage, ct));
}
