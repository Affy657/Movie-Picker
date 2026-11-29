using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Route(ApiRoutePrefix.V1 + "/groups/{id}/availability-poll")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status404NotFound)]
[ProducesResponseType(StatusCodes.Status429TooManyRequests)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class FriendGroupAvailabilityPollController : ControllerBase
{
    [HttpPost]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(typeof(GroupAvailabilityPollResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Open(
        string id,
        [FromBody] OpenGroupAvailabilityPollRequest request,
        [FromServices] IOpenGroupAvailabilityPollHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Created(string.Empty, await handler.HandleAsync(userId, id, request, ct));
    }

    [HttpPatch("{pollId}")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(typeof(GroupAvailabilityPollResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Update(
        string id,
        string pollId,
        [FromBody] UpdateGroupAvailabilityPollRequest request,
        [FromServices] IUpdateGroupAvailabilityPollHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, id, pollId, request, ct));
    }

    [HttpDelete("{pollId}")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> Close(
        string id,
        string pollId,
        [FromServices] ICloseGroupAvailabilityPollHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, id, pollId, ct);
        return NoContent();
    }

    [HttpPut("{pollId}/answers/{slotId}")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(typeof(GroupAvailabilityPollResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Answer(
        string id,
        string pollId,
        string slotId,
        [FromBody] AnswerGroupAvailabilityPollRequest request,
        [FromServices] IAnswerGroupAvailabilityPollHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, id, pollId, slotId, request.Choice, ct));
    }

    [HttpDelete("{pollId}/answers/{slotId}")]
    [EnableRateLimiting(RateLimitingExtensions.FriendGroupMutationPolicy)]
    [ProducesResponseType(typeof(GroupAvailabilityPollResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> ClearAnswer(
        string id,
        string pollId,
        string slotId,
        [FromServices] IAnswerGroupAvailabilityPollHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, id, pollId, slotId, null, ct));
    }
}
