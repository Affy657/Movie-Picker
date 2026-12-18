using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Domain.Assistants;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class AssistantBearerHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IAuthenticateAssistantHandler authenticate,
    AssistantEndpoints endpoints) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "AssistantBearer";
    public const string ScopeClaim = "scope";
    public const string ConnectionClaim = "assistant_connection";

    private const string BearerPrefix = "Bearer ";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var token = PresentedToken();
        if (token is null)
            return AuthenticateResult.NoResult();
        var caller = await authenticate.HandleAsync(token, Context.RequestAborted);
        if (caller is null)
            return AuthenticateResult.Fail("invalid_token");
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, caller.UserId),
            new(ConnectionClaim, caller.ConnectionId)
        };
        claims.AddRange(caller.Scopes.Select(scope => new Claim(ScopeClaim, scope)));
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, SchemeName));
        return AuthenticateResult.Success(new AuthenticationTicket(principal, SchemeName));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status401Unauthorized;
        var error = PresentedToken() is null ? string.Empty : ", error=\"invalid_token\"";
        Response.Headers.WWWAuthenticate =
            $"Bearer resource_metadata=\"{endpoints.ResourceMetadata}\", scope=\"{AssistantScopes.Format(AssistantScopes.All)}\"{error}";
        return Task.CompletedTask;
    }

    protected override Task HandleForbiddenAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = StatusCodes.Status403Forbidden;
        Response.Headers.WWWAuthenticate =
            $"Bearer error=\"insufficient_scope\", scope=\"{AssistantScopes.Format(AssistantScopes.All)}\", resource_metadata=\"{endpoints.ResourceMetadata}\"";
        return Task.CompletedTask;
    }

    public static bool Allows(ClaimsPrincipal user, string scope) =>
        user.Identity?.AuthenticationType == SchemeName && user.HasClaim(ScopeClaim, scope);

    private string? PresentedToken()
    {
        var header = Request.Headers.Authorization.ToString();
        return header.StartsWith(BearerPrefix, StringComparison.OrdinalIgnoreCase)
            ? header[BearerPrefix.Length..].Trim()
            : null;
    }
}
