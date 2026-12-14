using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Route(ApiRoutePrefix.V1 + "/watchlist")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class WatchlistController : ControllerBase
{
    [HttpGet]
    [EndpointSummary("Get the account's watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.WatchlistReadPolicy)]
    [ProducesResponseType(typeof(WatchlistResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Get(
        [FromQuery] int skip,
        [FromQuery] int? take,
        [FromServices] IGetWatchlistHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, includeLetterboxd: true, skip, take, ct);
        return Ok(result);
    }

    [HttpGet("availability")]
    [EndpointSummary("Get the streaming availability of the watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.WatchlistReadPolicy)]
    [ProducesResponseType(typeof(WatchlistAvailabilityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetAvailability(
        [FromQuery] int skip,
        [FromQuery] int? take,
        [FromServices] IGetWatchlistAvailabilityHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, skip, take, ct);
        return Ok(result);
    }

    [HttpPost]
    [EndpointSummary("Add a movie to the watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.WatchlistMutationPolicy)]
    [ProducesResponseType(typeof(WatchlistItemResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Add(
        [FromBody] AddWatchlistItemRequest request,
        [FromServices] IAddToWatchlistHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var item = await handler.HandleAsync(userId, request, ct);
        return Created(string.Empty, item);
    }

    [HttpDelete("{tmdbId:int}")]
    [EndpointSummary("Remove a movie from the watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.WatchlistMutationPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Remove(
        int tmdbId,
        [FromServices] IRemoveFromWatchlistHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct,
        [FromQuery] MovieMediaType mediaType = MovieMediaType.Movie)
    {
        await handler.HandleAsync(userId, tmdbId, mediaType, ct);
        return NoContent();
    }
}
