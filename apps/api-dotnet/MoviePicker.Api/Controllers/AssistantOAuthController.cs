using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[ApiExplorerSettings(IgnoreApi = true)]
[Route(AssistantEndpoints.OAuthSegment)]
public sealed class AssistantOAuthController : ControllerBase
{
    public sealed record TokenResponse(
        [property: JsonPropertyName("access_token")] string AccessToken,
        [property: JsonPropertyName("token_type")] string TokenType,
        [property: JsonPropertyName("expires_in")] int ExpiresIn,
        [property: JsonPropertyName("refresh_token")] string RefreshToken,
        [property: JsonPropertyName("scope")] string Scope);

    public sealed record TokenError(
        [property: JsonPropertyName("error")] string Error,
        [property: JsonPropertyName("error_description")] string? ErrorDescription);

    [HttpGet(AssistantEndpoints.AuthorizeSegment)]
    [EnableRateLimiting(RateLimitingExtensions.AssistantOAuthPolicy)]
    public async Task<IActionResult> Authorize(
        [FromServices] IStartAssistantAuthorizationHandler handler,
        [FromServices] IOptions<MoviePickerOptions> options,
        [FromQuery(Name = "response_type")] string? responseType,
        [FromQuery(Name = "client_id")] string? clientId,
        [FromQuery(Name = "redirect_uri")] string? redirectUri,
        [FromQuery(Name = "code_challenge")] string? codeChallenge,
        [FromQuery(Name = "code_challenge_method")] string? codeChallengeMethod,
        [FromQuery(Name = "state")] string? state,
        [FromQuery(Name = "scope")] string? scope,
        [FromQuery(Name = "resource")] string? resource,
        CancellationToken ct)
    {
        var outcome = await handler.HandleAsync(
            new AssistantAuthorizeQuery(responseType, clientId, redirectUri, codeChallenge, codeChallengeMethod, state, scope, resource),
            ct);
        switch (outcome)
        {
            case AssistantAuthorizeOutcome.AwaitingConsent pending:
                AssistantRequestCookie.Issue(HttpContext, pending.BindingSecret);
                return Redirect(options.Value.ResolvedWebBaseUrl() + FrontRoutes.AssistantAuthorization(pending.RequestId));
            case AssistantAuthorizeOutcome.ReturnToClient back:
                return Redirect(back.RedirectUrl);
            default:
                throw new InvalidOperationException("Unknown authorization outcome");
        }
    }

    [HttpPost(AssistantEndpoints.TokenSegment)]
    [Consumes("application/x-www-form-urlencoded")]
    [EnableRateLimiting(RateLimitingExtensions.AssistantOAuthPolicy)]
    public async Task<IActionResult> Token(
        [FromServices] IExchangeAssistantTokenHandler handler,
        [FromForm(Name = "grant_type")] string? grantType,
        [FromForm(Name = "code")] string? code,
        [FromForm(Name = "redirect_uri")] string? redirectUri,
        [FromForm(Name = "client_id")] string? clientId,
        [FromForm(Name = "code_verifier")] string? codeVerifier,
        [FromForm(Name = "refresh_token")] string? refreshToken,
        [FromForm(Name = "scope")] string? scope,
        [FromForm(Name = "resource")] string? resource,
        CancellationToken ct)
    {
        Response.Headers.CacheControl = "no-store";
        Response.Headers.Pragma = "no-cache";
        var outcome = await handler.HandleAsync(
            new AssistantTokenRequest(grantType, code, redirectUri, clientId, codeVerifier, refreshToken, scope, resource),
            ct);
        if (outcome.Tokens is not { } tokens)
            return BadRequest(new TokenError(outcome.Error!, outcome.ErrorDescription));
        return Ok(new TokenResponse(tokens.AccessToken, "Bearer", tokens.ExpiresIn, tokens.RefreshToken, tokens.Scope));
    }

    [HttpPost(AssistantEndpoints.RevokeSegment)]
    [Consumes("application/x-www-form-urlencoded")]
    [EnableRateLimiting(RateLimitingExtensions.AssistantOAuthPolicy)]
    public async Task<IActionResult> Revoke(
        [FromServices] IRevokeAssistantTokenHandler handler,
        [FromForm(Name = "token")] string? token,
        [FromForm(Name = "client_id")] string? clientId,
        CancellationToken ct)
    {
        await handler.HandleAsync(token, clientId, ct);
        return Ok();
    }
}
