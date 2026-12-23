using System.Globalization;
using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Timeouts;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Auth.OAuth;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;
using MoviePicker.Api.Application.UseCases.Auth.TwoFactor;
using MoviePicker.Api.Application.UseCases.GuestAccess;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Infrastructure.Web.OpenApi;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/auth")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class AuthController : ControllerBase
{
    private Task SignInAsync(string userId, string displayName, string method, TimeProvider clock) =>
        CookieSignIn.SignInAsync(HttpContext, userId, displayName, method, clock);

    private bool IsRecentlyAuthenticated(TimeProvider clock) =>
        RecentAuthentication.IsRecent(User, clock.GetUtcNow());

    private static readonly JsonSerializerOptions DataExportJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    [HttpPost("register")]
    [EndpointSummary("Create an account with an email and a password")]
    [EnableRateLimiting(RateLimitingExtensions.AuthRegisterPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthRegisterPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthRegisterHourlyPolicy)]
    [ProducesResponseType(typeof(RegisterResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Register(
        [FromBody] RegisterRequest request,
        [FromServices] IRegisterUserHandler handler,
        [FromServices] IUsageRecorder usage,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(request, ct);
        await SignInAsync(result.UserId, result.DisplayName, SignInMethods.Password, clock);
        await usage.RecordAsync(UsageCount.SignedUp(UsageCount.FormMethod, EntryOrigin.Of(request.ReturnTo)), ct);
        return CreatedAtAction(nameof(Me), null, result);
    }

    [HttpPost("login")]
    [EndpointSummary("Sign in with an email and a password")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(typeof(LoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Login(
        [FromBody] LoginRequest request,
        [FromServices] ILoginUserHandler handler,
        [FromServices] IUsageRecorder usage,
        [FromServices] ISecretSealer sealer,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(request, ct);
        if (result.TwoFactorRequired)
        {
            var challenge = TwoFactorChallenge.New(result.UserId, SignInMethods.Password, ReturnToPolicy.Sanitize(request.ReturnTo));
            TwoFactorChallengeCookie.Issue(HttpContext, challenge, sealer, clock.GetUtcNow());
            return Ok(new LoginResponse { TwoFactorRequired = true });
        }

        await SignInAsync(result.UserId, result.DisplayName, SignInMethods.Password, clock);
        await usage.RecordAsync(UsageCount.LoggedIn(UsageCount.FormMethod, EntryOrigin.Of(request.ReturnTo)), ct);
        return Ok(result);
    }

    [HttpPost("two-factor/verify")]
    [EndpointSummary("Finish a sign-in with a two-factor or backup code")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(typeof(TwoFactorLoginResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> VerifyTwoFactor(
        [FromBody] TwoFactorCodeRequest request,
        [FromServices] IVerifyTwoFactorLoginHandler handler,
        [FromServices] IUsageRecorder usage,
        [FromServices] ISecretSealer sealer,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        var challenge = TwoFactorChallengeCookie.Read(HttpContext, sealer) ?? throw Errors.TwoFactorChallengeExpired();
        var result = await handler.HandleAsync(challenge, request.Code, ct);
        TwoFactorChallengeCookie.Clear(HttpContext);
        await SignInAsync(result.UserId, result.DisplayName, challenge.Method, clock);
        await usage.RecordAsync(UsageCount.LoggedIn(challenge.Method, EntryOrigin.Of(challenge.ReturnTo)), ct);
        return Ok(result);
    }

    [HttpPost("guest/resume")]
    [EndpointSummary("Resume a guest session from its return token")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(typeof(GuestResumeResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ResumeGuest(
        [FromBody] GuestResumeRequest request,
        [FromServices] IResumeGuestHandler handler,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        if (User.Identity?.IsAuthenticated == true && !GuestPrincipal.IsGuest(User))
            throw Errors.AlreadySignedIn();
        var guest = await handler.HandleAsync(request.Token, ct);
        await CookieSignIn.SignInGuestAsync(HttpContext, guest.Id, guest.DisplayName, clock);
        return Ok(new GuestResumeResponse { DisplayName = guest.DisplayName });
    }

    [HttpPost("logout")]
    [EndpointSummary("Sign out and end the current session")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLogoutPolicy)]
    [Authorize(Policy = AuthPolicies.MemberOrGuest)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Logout(
        [FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] LogoutRequest? request,
        [CurrentUserId] string userId,
        [FromServices] ILogoutHandler handler)
    {
        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        await handler.HandleAsync(userId, request?.PushEndpoint, CancellationToken.None);
        return NoContent();
    }

    private const string FrontLoginPath = FrontRoutes.Login;
    private const string FrontIntegrationsPath = FrontRoutes.AccountIntegrations;
    private const string FrontCallbackPath = FrontRoutes.OAuthCallback;
    private const string ReturnToItemKey = "returnTo";
    internal const string ProviderItemKey = "oauthProvider";
    private const string ReauthenticationRequiredError = "reauthentication_required";

    [HttpGet("oauth/providers")]
    [EndpointSummary("List the OAuth providers enabled on this server")]
    [ProducesResponseType(typeof(OAuthProvidersResponse), StatusCodes.Status200OK)]
    public IActionResult ListOAuthProviders([FromServices] OAuthProviderCatalog catalog) =>
        Ok(new OAuthProvidersResponse { Providers = catalog.Enabled });

    [HttpGet("oauth/{provider}/start")]
    [EndpointSummary("Start a Google or GitHub sign-in")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(StatusCodes.Status302Found)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public IActionResult OAuthStart(
        [ValuesOf(typeof(OAuthProviders))] string provider,
        [FromQuery] string? returnTo,
        [FromServices] OAuthProviderCatalog catalog,
        [FromServices] IOptions<MoviePickerOptions> options,
        [FromServices] TimeProvider clock)
    {
        if (!OAuthProviders.TryResolve(provider, out var knownProvider) || !catalog.IsEnabled(knownProvider))
            return NotFound();

        if (User.Identity?.IsAuthenticated == true && !IsRecentlyAuthenticated(clock))
            return Redirect(BuildFrontUrl(options.Value.ResolvedWebBaseUrl(), FrontIntegrationsPath, (FrontRoutes.OAuthErrorQueryParam, ReauthenticationRequiredError)));

        var props = new AuthenticationProperties
        {
            RedirectUri = $"/{ApiRoutePrefix.V1}/auth/oauth/{knownProvider}/callback"
        };
        props.Items[ReturnToItemKey] = ReturnToPolicy.Sanitize(returnTo);
        props.Items[ProviderItemKey] = knownProvider;
        return Challenge(props, knownProvider);
    }

    [HttpGet("oauth/{provider}/callback")]
    [EndpointSummary("Complete a Google or GitHub sign-in")]
    [EnableRateLimiting(RateLimitingExtensions.AuthLoginPolicy)]
    [ProducesResponseType(StatusCodes.Status302Found)]
    public async Task<IActionResult> OAuthCallback(
        [ValuesOf(typeof(OAuthProviders))] string provider,
        [FromServices] IOAuthLoginHandler loginHandler,
        [FromServices] IOAuthLinkHandler linkHandler,
        [FromServices] IUsageRecorder usage,
        [FromServices] OAuthProviderCatalog catalog,
        [FromServices] IOptions<MoviePickerOptions> options,
        [FromServices] ISecretSealer sealer,
        [FromServices] TimeProvider clock,
        [FromServices] ILogger<AuthController> logger,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var webBase = options.Value.ResolvedWebBaseUrl();

        if (!OAuthProviders.TryResolve(provider, out var knownProvider) || !catalog.IsEnabled(knownProvider))
            return Redirect(BuildFrontUrl(webBase, FrontLoginPath, (FrontRoutes.OAuthErrorQueryParam, "provider_disabled")));

        var externalResult = await HttpContext.AuthenticateAsync(AuthConstants.ExternalCookieScheme);
        await HttpContext.SignOutAsync(AuthConstants.ExternalCookieScheme);

        if (!externalResult.Succeeded || externalResult.Principal is null)
            return Redirect(BuildFrontUrl(webBase, FrontLoginPath, (FrontRoutes.OAuthErrorQueryParam, "external_auth_failed")));

        if (!WasIssuedBy(externalResult.Properties, knownProvider))
        {
            logger.LogWarning("OAuth callback: the external ticket does not come from {Provider}", knownProvider);
            return Redirect(BuildFrontUrl(webBase, FrontLoginPath, (FrontRoutes.OAuthErrorQueryParam, "external_auth_failed")));
        }

        var returnTo = ReturnToPolicy.Sanitize(
            externalResult.Properties?.Items.TryGetValue(ReturnToItemKey, out var storedReturnTo) == true
                ? storedReturnTo
                : null);

        var info = ExtractExternalLoginInfo(knownProvider, externalResult.Principal);
        if (info is null)
            return Redirect(BuildFrontUrl(webBase, FrontLoginPath, (FrontRoutes.OAuthErrorQueryParam, "provider_error"), (FrontRoutes.ReturnToQueryParam, returnTo)));

        var currentUserId = currentUser.GetUserId();
        if (!string.IsNullOrEmpty(currentUserId))
            return await LinkToSignedInAccountAsync(currentUserId, knownProvider, info, linkHandler, clock, webBase, logger, ct);

        OAuthOutcome loginOutcome;
        try
        {
            loginOutcome = await loginHandler.HandleAsync(info, externalResult.Properties?.GetTokenValue("access_token"), ct);
        }
        catch (MoviePickerException ex)
        {
            logger.LogWarning(ex, "OAuth callback: {Provider} sign-in failed ({Reason})", knownProvider, ex.Reason);
            return Redirect(BuildFrontUrl(
                webBase,
                FrontLoginPath,
                (FrontRoutes.OAuthErrorQueryParam, ex.Reason ?? ErrorCodes.OAuthLinkFailed),
                (FrontRoutes.ReturnToQueryParam, returnTo)));
        }

        if (loginOutcome.Kind != OAuthOutcomeKind.SignedIn || loginOutcome.User is null)
        {
            return Redirect(BuildFrontUrl(webBase, FrontLoginPath, (FrontRoutes.OAuthErrorQueryParam, OAuthErrorCodeOf(loginOutcome.Kind)), (FrontRoutes.ReturnToQueryParam, returnTo)));
        }

        if (loginOutcome.User.TwoFactor is not null)
        {
            TwoFactorChallengeCookie.Issue(
                HttpContext,
                TwoFactorChallenge.New(loginOutcome.User.Id, knownProvider, returnTo),
                sealer,
                clock.GetUtcNow());
            return Redirect(BuildFrontUrl(
                webBase,
                FrontLoginPath,
                (FrontRoutes.TwoFactorQueryParam, FrontRoutes.TwoFactorRequiredValue),
                (FrontRoutes.ReturnToQueryParam, returnTo)));
        }

        if (!await TrySignInUnlessSuspendedAsync(loginOutcome.User.Id, loginOutcome.User.DisplayName, knownProvider, clock))
            return Redirect(BuildFrontUrl(webBase, FrontLoginPath, (FrontRoutes.OAuthErrorQueryParam, ErrorCodes.AccountSuspended), (FrontRoutes.ReturnToQueryParam, returnTo)));
        await usage.RecordAsync(
            loginOutcome.IsNewAccount
                ? UsageCount.SignedUp(knownProvider, EntryOrigin.Of(returnTo))
                : UsageCount.LoggedIn(knownProvider, EntryOrigin.Of(returnTo)),
            ct);

        return Redirect(BuildFrontUrl(
            webBase,
            FrontCallbackPath,
            (FrontRoutes.ReturnToQueryParam, returnTo),
            (FrontRoutes.OAuthProviderQueryParam, knownProvider),
            (FrontRoutes.OAuthOutcomeQueryParam, loginOutcome.IsNewAccount ? "signup" : "login")));
    }

    private async Task<bool> TrySignInUnlessSuspendedAsync(string userId, string displayName, string provider, TimeProvider clock)
    {
        try
        {
            await SignInAsync(userId, displayName, provider, clock);
            return true;
        }
        catch (ForbiddenException refused) when (refused.Reason == ErrorCodes.AccountSuspended)
        {
            return false;
        }
    }

    private static string OAuthErrorCodeOf(OAuthOutcomeKind kind) =>
        kind switch
        {
            OAuthOutcomeKind.PasswordAccountRequiresManualLink => "account_exists",
            OAuthOutcomeKind.UnlinkedIdentityRequiresManualLink => "identity_unlinked",
            _ => "email_not_verified"
        };

    private static bool WasIssuedBy(AuthenticationProperties? ticket, string provider) =>
        ticket?.Items.TryGetValue(ProviderItemKey, out var issuer) == true
        && string.Equals(issuer, provider, StringComparison.Ordinal);

    private async Task<IActionResult> LinkToSignedInAccountAsync(
        string currentUserId,
        string provider,
        ExternalLoginInfo info,
        IOAuthLinkHandler linkHandler,
        TimeProvider clock,
        string webBase,
        ILogger<AuthController> logger,
        CancellationToken ct)
    {
        if (!IsRecentlyAuthenticated(clock))
            return Redirect(BuildFrontUrl(webBase, FrontIntegrationsPath, (FrontRoutes.OAuthErrorQueryParam, ReauthenticationRequiredError)));

        OAuthOutcome linkOutcome;
        try
        {
            linkOutcome = await linkHandler.HandleAsync(currentUserId, info, ct);
        }
        catch (MoviePickerException ex)
        {
            logger.LogWarning(ex, "OAuth callback: {Provider} link failed ({Reason})", provider, ex.Reason);
            return Redirect(BuildFrontUrl(
                webBase,
                FrontIntegrationsPath,
                (FrontRoutes.OAuthErrorQueryParam, ex.Reason ?? ErrorCodes.OAuthLinkFailed)));
        }

        return linkOutcome.Kind switch
        {
            OAuthOutcomeKind.Linked => Redirect(BuildFrontUrl(webBase, FrontIntegrationsPath, (FrontRoutes.OAuthLinkedQueryParam, provider))),
            OAuthOutcomeKind.ProviderAlreadyLinked => Redirect(BuildFrontUrl(webBase, FrontIntegrationsPath, (FrontRoutes.OAuthErrorQueryParam, "provider_already_linked"))),
            _ => Redirect(BuildFrontUrl(webBase, FrontIntegrationsPath, (FrontRoutes.OAuthErrorQueryParam, "identity_taken")))
        };
    }

    [HttpDelete("me/identities/{provider}")]
    [EndpointSummary("Unlink a Google or GitHub identity from the account")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> UnlinkIdentity(
        [ValuesOf(typeof(OAuthProviders))] string provider,
        [FromServices] IOAuthUnlinkHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        if (!OAuthProviders.TryResolve(provider, out var knownProvider))
            return NotFound();
        await handler.HandleAsync(userId, knownProvider, AuthSessionKey.Of(HttpContext), IsRecentlyAuthenticated(clock), ct);
        return NoContent();
    }

    private static string BuildFrontUrl(string baseUrl, string path, params (string Key, string? Value)[] queryParams)
    {
        var query = string.Join(
            '&',
            queryParams
                .Where(p => !string.IsNullOrEmpty(p.Value))
                .Select(p => $"{Uri.EscapeDataString(p.Key)}={Uri.EscapeDataString(p.Value!)}"));
        return string.IsNullOrEmpty(query) ? $"{baseUrl}{path}" : $"{baseUrl}{path}?{query}";
    }

    private static ExternalLoginInfo? ExtractExternalLoginInfo(string provider, ClaimsPrincipal principal)
    {
        var subject = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        if (string.IsNullOrWhiteSpace(subject))
            return null;

        var emailVerified = string.Equals(
            principal.FindFirstValue("email_verified"), "true", StringComparison.OrdinalIgnoreCase);

        return new ExternalLoginInfo
        {
            Provider = provider,
            Subject = subject,
            Email = principal.FindFirstValue(ClaimTypes.Email),
            EmailVerified = emailVerified,
            DisplayName = principal.FindFirstValue(ClaimTypes.Name) ?? string.Empty
        };
    }

    [HttpGet("me")]
    [EndpointSummary("Get the signed-in account")]
    [Authorize(Policy = AuthPolicies.MemberOrGuest)]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Me(
        [FromServices] IGetUserProfileHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var profile = await handler.HandleAsync(userId, ct);
        return Ok(profile);
    }

    [HttpPatch("me")]
    [EndpointSummary("Update the signed-in account")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> PatchMe(
        [FromBody] PatchUserProfileRequest? request,
        [FromServices] IPatchUserProfileHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        if (request is null)
        {
            return BadRequest(
                ApiErrorResponse.FromHttpContext(HttpContext, StatusCodes.Status400BadRequest, "JSON body required", ErrorCodes.ValidationFailed));
        }

        var profile = await handler.HandleAsync(userId, request, ct);
        return Ok(profile);
    }

    [HttpPatch("me/password")]
    [EndpointSummary("Change the account password")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthChangePasswordPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ChangePassword(
        [FromBody] ChangePasswordRequest? request,
        [FromServices] IChangePasswordHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        if (request is null)
            return BadRequest(
                ApiErrorResponse.FromHttpContext(HttpContext, StatusCodes.Status400BadRequest, "JSON body required", ErrorCodes.ValidationFailed));

        await handler.HandleAsync(userId, request, IsRecentlyAuthenticated(clock), ct);

        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);

        return NoContent();
    }

    [HttpGet("me/export")]
    [EndpointSummary("Export every piece of data the account owns")]
    [RequestTimeout(RequestTimeoutPolicies.LongRunning)]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.AuthExportDataPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthExportDataPolicy)]
    [ProducesResponseType(typeof(UserDataExportResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ExportMyData(
        [FromServices] IExportUserDataHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var export = await handler.HandleAsync(userId, ct);
        var json = JsonSerializer.Serialize(export, DataExportJsonOptions);
        var bytes = Encoding.UTF8.GetBytes(json);
        var fileName = string.Create(
            CultureInfo.InvariantCulture,
            $"movie-picker-mes-donnees-{export.ExportedAt:yyyy-MM-dd}.json");
        Response.Headers.CacheControl = "no-store";
        return File(bytes, "application/json", fileName);
    }

    [HttpDelete("me")]
    [EndpointSummary("Delete the account and everything it owns")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.AuthDeleteAccountPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthDeleteAccountPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> DeleteMe(
        [FromBody] DeleteAccountRequest? request,
        [FromServices] IDeleteAccountHandler handler,
        [FromServices] TimeProvider clock,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        if (request is null)
            return BadRequest(
                ApiErrorResponse.FromHttpContext(HttpContext, StatusCodes.Status400BadRequest, "JSON body required", ErrorCodes.ValidationFailed));

        await handler.HandleAsync(userId, request, IsRecentlyAuthenticated(clock), ct);

        await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);

        return NoContent();
    }

    [HttpPost("me/email-verification")]
    [EndpointSummary("Send the email confirmation link again")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.AuthEmailVerificationRequestPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthEmailVerificationRequestPolicy)]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> ResendEmailVerification(
        [FromBody] EmailVerificationRequest request,
        [FromServices] IResendEmailVerificationHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, request, ct);
        return Accepted();
    }

    [HttpPost("email-verification/confirm")]
    [EndpointSummary("Confirm an email address from its link")]
    [EnableRateLimiting(RateLimitingExtensions.AuthEmailVerificationConfirmPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthEmailVerificationConfirmPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ConfirmEmailVerification(
        [FromBody] EmailVerificationConfirmRequest request,
        [FromServices] IConfirmEmailVerificationHandler handler,
        CancellationToken ct)
    {
        await handler.HandleAsync(request, ct);
        return NoContent();
    }

    [HttpPost("password-reset/request")]
    [EndpointSummary("Email a password reset link")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPasswordResetRequestPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthPasswordResetRequestPolicy)]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RequestPasswordReset(
        [FromBody] PasswordResetRequest request,
        [FromServices] IRequestPasswordResetHandler handler,
        CancellationToken ct)
    {
        var clientIp = HttpContext.Connection.RemoteIpAddress?.ToString();
        var userAgent = Request.Headers.UserAgent.ToString();
        if (string.IsNullOrWhiteSpace(userAgent)) userAgent = null;
        await handler.HandleAsync(request, clientIp, userAgent, ct);
        return Accepted();
    }

    [HttpPost("password-reset/verify")]
    [EndpointSummary("Check that a password reset token is still valid")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPasswordResetConfirmPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthPasswordResetConfirmPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> VerifyPasswordReset(
        [FromBody] PasswordResetVerifyRequest request,
        [FromServices] IVerifyPasswordResetHandler handler,
        CancellationToken ct)
    {
        await handler.HandleAsync(request, ct);
        return NoContent();
    }

    [HttpPost("password-reset/confirm")]
    [EndpointSummary("Set a new password from a reset token")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPasswordResetConfirmPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AuthPasswordResetConfirmPolicy)]
    [ProducesResponseType(typeof(PasswordResetConfirmResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ConfirmPasswordReset(
        [FromBody] PasswordResetConfirmRequest request,
        [FromServices] IConfirmPasswordResetHandler handler,
        CancellationToken ct)
    {
        var response = await handler.HandleAsync(request, ct);
        return Ok(response);
    }
}
