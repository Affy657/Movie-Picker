using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/notifications")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class NotificationsController : ControllerBase
{
    [HttpGet("vapid-public-key")]
    [EndpointSummary("Get the public key for web push subscriptions")]
    [ProducesResponseType(typeof(object), StatusCodes.Status200OK)]
    public IActionResult GetVapidPublicKey([FromServices] IOptions<MoviePickerOptions> options)
    {
        return Ok(new { publicKey = options.Value.VapidPublicKey ?? string.Empty });
    }

    [HttpPost("subscriptions")]
    [EndpointSummary("Subscribe a device to push notifications")]
    [EnableRateLimiting(RateLimitingExtensions.NotificationMutationPolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Subscribe(
        [FromBody] SubscribePushRequest request,
        [FromServices] ISubscribePushHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, request, ct);
        return NoContent();
    }

    [HttpDelete("subscriptions")]
    [EndpointSummary("Unsubscribe a device from push notifications")]
    [EnableRateLimiting(RateLimitingExtensions.NotificationMutationPolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Unsubscribe(
        [FromBody] UnsubscribePushRequest request,
        [FromServices] IUnsubscribePushHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, request.Endpoint, ct);
        return NoContent();
    }

    [HttpGet("preferences")]
    [EndpointSummary("Get the notification preferences")]
    [Authorize]
    [ProducesResponseType(typeof(NotificationPreferencesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetPreferences(
        [FromServices] IGetNotificationPreferencesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, ct);
        return Ok(result);
    }

    [HttpPatch("preferences")]
    [EndpointSummary("Update the notification preferences")]
    [EnableRateLimiting(RateLimitingExtensions.NotificationMutationPolicy)]
    [Authorize]
    [ProducesResponseType(typeof(NotificationPreferencesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> PatchPreferences(
        [FromBody] PatchNotificationPreferencesRequest request,
        [FromServices] IPatchNotificationPreferencesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, request, ct);
        return Ok(result);
    }

    [HttpGet("inbox")]
    [EndpointSummary("List the notifications in the inbox")]
    [Authorize]
    [ProducesResponseType(typeof(NotificationInboxResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetInbox(
        [FromServices] IGetInboxHandler handler,
        [FromQuery] int? limit,
        [FromQuery] int? offset,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, limit, offset, ct);
        return Ok(result);
    }

    [HttpGet("inbox/unread-count")]
    [EndpointSummary("Count the unread notifications")]
    [Authorize]
    [ProducesResponseType(typeof(NotificationUnreadCountResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetUnreadCount(
        [FromServices] IGetUnreadCountHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, ct);
        return Ok(result);
    }

    [HttpPost("inbox/read-all")]
    [EndpointSummary("Mark every notification as read")]
    [EnableRateLimiting(RateLimitingExtensions.NotificationMutationPolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> MarkAllRead(
        [FromServices] IMarkAllReadHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, ct);
        return NoContent();
    }

    [HttpPost("inbox/{id}/read")]
    [EndpointSummary("Mark a notification as read")]
    [EnableRateLimiting(RateLimitingExtensions.NotificationMutationPolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> MarkOneRead(
        string id,
        [FromServices] IMarkOneReadHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, id, ct);
        return NoContent();
    }
}
