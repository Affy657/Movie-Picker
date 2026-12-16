using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Route(ApiRoutePrefix.V1 + "/groups")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status429TooManyRequests)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class FriendGroupWatchlistController : ControllerBase
{
    [HttpGet("watchlists")]
    [EndpointSummary("List the shared watchlists of the account's friend groups")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupReadPolicy)]
    [ProducesResponseType(typeof(FriendGroupWatchlistsResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] int? tmdbId,
        [FromServices] IListGroupWatchlistsHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct,
        [FromQuery] MovieMediaType mediaType = MovieMediaType.Movie)
    {
        var probe = tmdbId is { } probedId ? new MovieListTitle(probedId, mediaType) : null;
        return Ok(await handler.HandleAsync(userId, probe, ct));
    }

    [HttpGet("{id}/watchlist")]
    [EndpointSummary("Get the shared watchlist of a friend group")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupReadPolicy)]
    [ProducesResponseType(typeof(FriendGroupWatchlistResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(
        string id,
        [FromServices] IGetGroupWatchlistHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, id, ct));
    }

    [HttpGet("{id}/shared-wishes")]
    [EndpointSummary("List the movies several members of a group want to see")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupReadPolicy)]
    [ProducesResponseType(typeof(FriendGroupSharedWishesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetSharedWishes(
        string id,
        [FromServices] IGetGroupSharedWishesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, id, ct));
    }

    [HttpGet("{id}/watchlist/availability")]
    [EndpointSummary("Get the streaming availability of a group watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.WatchlistReadPolicy)]
    [ProducesResponseType(typeof(WatchlistAvailabilityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetAvailability(
        string id,
        [FromServices] IGetGroupWatchlistAvailabilityHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, id, ct));
    }

    [HttpPost("{id}/watchlist/items")]
    [EndpointSummary("Add a movie to a group watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(typeof(MovieListItemResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(MovieListItemResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> AddItem(
        string id,
        [FromBody] AddWatchlistItemRequest request,
        [FromServices] IAddGroupWatchlistItemHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var addition = await handler.HandleAsync(userId, id, request, ct);
        return addition.Created ? Created(string.Empty, addition.Item) : Ok(addition.Item);
    }

    [HttpDelete("{id}/watchlist/items/{tmdbId:int}")]
    [EndpointSummary("Remove a movie from a group watchlist")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveItem(
        string id,
        int tmdbId,
        [FromServices] IRemoveGroupWatchlistItemHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct,
        [FromQuery] MovieMediaType mediaType = MovieMediaType.Movie)
    {
        await handler.HandleAsync(userId, id, new MovieListTitle(tmdbId, mediaType), ct);
        return NoContent();
    }
}
