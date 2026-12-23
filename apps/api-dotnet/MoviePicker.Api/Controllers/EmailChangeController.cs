using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Authorize]
[Route(ApiRoutePrefix.V1 + "/auth/me/email-change")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
[ProducesResponseType(StatusCodes.Status404NotFound)]
[ProducesResponseType(StatusCodes.Status429TooManyRequests)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class EmailChangeController : ControllerBase
{
    [HttpPost]
    [EndpointSummary("Ask to change the account's email address")]
    [EnableRateLimiting(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> RequestChange(
        [FromBody] EmailChangeRequest request,
        [FromServices] IEmailChangeHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.RequestAsync(
            userId,
            request,
            RecentAuthentication.IsRecent(User, clock.GetUtcNow()),
            SessionAuthMethod.IsPasskey(User),
            ct);
        return Accepted();
    }

    [HttpPost("resend")]
    [EndpointSummary("Send the link to the new email address again")]
    [EnableRateLimiting(RateLimitingExtensions.AuthEmailVerificationRequestPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthEmailVerificationRequestPolicy)]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Resend(
        [FromBody] EmailVerificationRequest request,
        [FromServices] IEmailChangeHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.ResendAsync(userId, request, ct);
        return Accepted();
    }

    [HttpDelete]
    [EndpointSummary("Cancel the email address change that is waiting")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Cancel(
        [FromServices] IEmailChangeHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.CancelAsync(userId, ct);
        return NoContent();
    }
}
