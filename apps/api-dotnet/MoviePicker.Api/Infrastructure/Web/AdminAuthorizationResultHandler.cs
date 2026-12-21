using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class AdminAuthorizationResultHandler : IAuthorizationMiddlewareResultHandler
{
    private readonly AuthorizationMiddlewareResultHandler _default = new();

    public async Task HandleAsync(RequestDelegate next, HttpContext context, AuthorizationPolicy policy, PolicyAuthorizationResult authorizeResult)
    {
        if (authorizeResult.Succeeded || !RequiresAdmin(context))
        {
            await _default.HandleAsync(next, context, policy, authorizeResult);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status404NotFound;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsync(GenericApiErrors.Json(context, StatusCodes.Status404NotFound), context.RequestAborted);
    }

    private static bool RequiresAdmin(HttpContext context) =>
        context.GetEndpoint() is { } endpoint && AuthPolicies.RequiresAdmin(endpoint.Metadata);
}
