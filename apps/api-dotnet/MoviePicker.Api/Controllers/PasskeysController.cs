using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Route(ApiRoutePrefix.V1 + "/auth/me/passkeys")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status429TooManyRequests)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class PasskeysController : ControllerBase
{
    [HttpGet]
    [EndpointSummary("List the account's passkeys")]
    [ProducesResponseType(typeof(PasskeyListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> List(
        [FromServices] IManagePasskeysHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct) =>
        Ok(await handler.ListAsync(userId, ct));

    [HttpPost("options")]
    [EndpointSummary("Get the WebAuthn options to add a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [ProducesResponseType(typeof(PasskeyOptionsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> StartRegistration(
        [FromBody] StartPasskeyRegistrationRequest request,
        [FromServices] IPasskeyRegistrationHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct) =>
        Ok(await handler.StartAsync(
            userId,
            request,
            RecentAuthentication.IsRecent(User, clock.GetUtcNow()),
            SessionAuthMethod.IsPasskey(User),
            ct));

    [HttpPost]
    [EndpointSummary("Add a passkey to the account")]
    [EnableRateLimiting(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [ProducesResponseType(typeof(PasskeyResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> FinishRegistration(
        [FromBody] FinishPasskeyCeremonyRequest request,
        [FromServices] IPasskeyRegistrationHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var added = await handler.FinishAsync(
            userId,
            request,
            Request.Headers.UserAgent.ToString(),
            RecentAuthentication.IsRecent(User, clock.GetUtcNow()),
            SessionAuthMethod.IsPasskey(User),
            ct);
        return CreatedAtAction(nameof(List), null, added);
    }

    [HttpPatch("{passkeyId}")]
    [EndpointSummary("Rename a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [ProducesResponseType(typeof(PasskeyResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Rename(
        string passkeyId,
        [FromBody] RenamePasskeyRequest request,
        [FromServices] IManagePasskeysHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct) =>
        Ok(await handler.RenameAsync(userId, passkeyId, request.Name, ct));

    [HttpDelete("{passkeyId}")]
    [EndpointSummary("Delete a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(
        string passkeyId,
        [FromServices] IManagePasskeysHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.DeleteAsync(
            userId,
            passkeyId,
            RecentAuthentication.IsRecent(User, clock.GetUtcNow()),
            SessionAuthMethod.IsPasskey(User),
            ct);
        return NoContent();
    }

    [HttpPost("prompt-snooze")]
    [EndpointSummary("Postpone the suggestion to add a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SnoozePrompt(
        [FromServices] IManagePasskeysHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.SnoozePromptAsync(userId, ct);
        return NoContent();
    }
}
