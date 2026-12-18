using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.MovieNights;
using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Route(ApiRoutePrefix.V1 + "/movies")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class MovieNightsController : ControllerBase
{
    [HttpGet("tmdb/{tmdbId:int}/nights")]
    [EndpointSummary("List the account's movie nights where a movie was proposed")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(MovieNightsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Get(
        int tmdbId,
        [FromQuery] MovieMediaType mediaType,
        [FromServices] IGetMovieNightsHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, tmdbId, mediaType, ct));
    }

    [HttpGet("tmdb/{tmdbId:int}/friends-watched")]
    [EndpointSummary("List the friends of the account who have already seen a movie")]
    [EnableRateLimiting(RateLimitingExtensions.WatchedReadPolicy)]
    [ProducesResponseType(typeof(FriendsWatchedResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetFriendsWatched(
        int tmdbId,
        [FromQuery] MovieMediaType mediaType,
        [FromServices] IGetFriendsWatchedHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, tmdbId, mediaType, ct));
    }
}
