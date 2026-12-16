using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/year-reviews")]
public sealed class YearReviewsController : ControllerBase
{
    [HttpGet("{slug}")]
    [EndpointSummary("Get a shared year in review")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.YearReviewPolicy)]
    [ProducesResponseType(typeof(GroupYearReviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Get(
        string slug,
        [FromServices] IGetSharedYearReviewHandler handler,
        CancellationToken ct) =>
        Ok(await handler.HandleAsync(slug, ct));
}
