using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class AssistantAuthorizationsController : ControllerBase
{
    [HttpGet("assistant-authorizations/{requestId}")]
    [EndpointSummary("Describe an assistant's pending request to connect to the account")]
    [Authorize]
    [ProducesResponseType(typeof(AssistantAuthorizationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Get(
        [FromServices] IGetAssistantAuthorizationHandler handler,
        string requestId,
        CancellationToken ct) =>
        Ok(await handler.HandleAsync(requestId, ct));

    [HttpPost("assistant-authorizations/{requestId}/approve")]
    [EndpointSummary("Let an assistant connect to the account and get the address to send the browser back to")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(AssistantAuthorizationDecisionResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Approve(
        [FromServices] IDecideAssistantAuthorizationHandler handler,
        [CurrentUserId] string userId,
        string requestId,
        [FromBody] ApproveAssistantAuthorizationRequest request,
        CancellationToken ct)
    {
        var decision = await handler.ApproveAsync(userId, requestId, AssistantRequestCookie.Read(HttpContext), request.AllowActions, ct);
        AssistantRequestCookie.Clear(HttpContext);
        return Ok(decision);
    }

    [HttpPost("assistant-authorizations/{requestId}/deny")]
    [EndpointSummary("Refuse an assistant's request to connect and get the address to send the browser back to")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(AssistantAuthorizationDecisionResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Deny(
        [FromServices] IDecideAssistantAuthorizationHandler handler,
        string requestId,
        CancellationToken ct)
    {
        var decision = await handler.DenyAsync(requestId, AssistantRequestCookie.Read(HttpContext), ct);
        AssistantRequestCookie.Clear(HttpContext);
        return Ok(decision);
    }

    [HttpGet("users/me/assistant-connections")]
    [EndpointSummary("List the assistants connected to the account")]
    [Authorize]
    [ProducesResponseType(typeof(AssistantConnectionListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ListConnections(
        [FromServices] IListAssistantConnectionsHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct) =>
        Ok(await handler.HandleAsync(userId, ct));

    [HttpDelete("users/me/assistant-connections/{connectionId}")]
    [EndpointSummary("Disconnect an assistant from the account")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RevokeConnection(
        [FromServices] IRevokeAssistantConnectionHandler handler,
        [CurrentUserId] string userId,
        string connectionId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, connectionId, ct);
        return NoContent();
    }
}
