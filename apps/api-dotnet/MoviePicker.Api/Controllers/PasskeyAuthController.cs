using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/auth/passkeys")]
[ProducesResponseType(StatusCodes.Status429TooManyRequests)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class PasskeyAuthController : ControllerBase
{
    [HttpPost("sign-in/options")]
    [EndpointSummary("Get the WebAuthn options to sign in with a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(typeof(PasskeyOptionsResponse), StatusCodes.Status200OK)]
    public IActionResult StartSignIn([FromServices] IPasskeySignInHandler handler) => Ok(handler.Start());

    [HttpPost("sign-in")]
    [EndpointSummary("Sign in with a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(typeof(PasskeySignInResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SignIn(
        [FromBody] FinishPasskeyCeremonyRequest request,
        [FromServices] IPasskeySignInHandler handler,
        [FromServices] IUsageRecorder usage,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        var result = await handler.FinishAsync(request, ct);
        await CookieSignIn.SignInAsync(HttpContext, result.UserId, result.DisplayName, SignInMethods.Passkey, clock);
        await usage.RecordAsync(UsageCount.LoggedIn(UsageCount.PasskeyMethod, EntryOrigin.Of(request.ReturnTo)), ct);
        return Ok(result);
    }

    [HttpPost("sign-up/options")]
    [EndpointSummary("Get the WebAuthn options to create an account with a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthRegisterPolicy)]
    [ProducesResponseType(typeof(PasskeyOptionsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> StartSignUp(
        [FromBody] StartPasskeySignUpRequest request,
        [FromServices] IPasskeySignUpHandler handler,
        CancellationToken ct) =>
        Ok(await handler.StartAsync(request, ct));

    [HttpPost("sign-up")]
    [EndpointSummary("Create an account with a passkey")]
    [EnableRateLimiting(RateLimitingExtensions.AuthRegisterPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthRegisterPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthRegisterHourlyPolicy)]
    [ProducesResponseType(typeof(RegisterResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SignUp(
        [FromBody] FinishPasskeyCeremonyRequest request,
        [FromServices] IPasskeySignUpHandler handler,
        [FromServices] IUsageRecorder usage,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        var result = await handler.FinishAsync(request, Request.Headers.UserAgent.ToString(), ct);
        await CookieSignIn.SignInAsync(HttpContext, result.UserId, result.DisplayName, SignInMethods.Passkey, clock);
        await usage.RecordAsync(UsageCount.SignedUp(UsageCount.PasskeyMethod, EntryOrigin.Of(request.ReturnTo)), ct);
        return CreatedAtAction(nameof(AuthController.Me), "Auth", null, result);
    }
}
