using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class AdminConsoleConcealmentMiddleware(RequestDelegate next, IAdminDirectory directory)
{
    public static readonly PathString ConsolePath = new("/" + ApiRoutePrefix.V1 + "/admin");

    public async Task InvokeAsync(HttpContext context)
    {
        if (!context.Request.Path.StartsWithSegments(ConsolePath)
            || IsAdminEndpoint(context)
            || AdminSessions.IsSiteSessionOfAnAdmin(context.User, directory))
        {
            await next(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status404NotFound;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsync(GenericApiErrors.Json(context, StatusCodes.Status404NotFound), context.RequestAborted);
    }

    private static bool IsAdminEndpoint(HttpContext context) =>
        context.GetEndpoint() is { } endpoint && AuthPolicies.RequiresAdmin(endpoint.Metadata);
}
