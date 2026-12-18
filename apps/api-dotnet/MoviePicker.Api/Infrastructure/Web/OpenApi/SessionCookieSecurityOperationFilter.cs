using Microsoft.AspNetCore.Authorization;
using Microsoft.OpenApi;
using MoviePicker.Api.Domain.Exceptions;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

public sealed class SessionCookieSecurityOperationFilter : IOperationFilter
{
    public const string SchemeName = "session";

    public static OpenApiSecurityScheme Scheme => new()
    {
        Type = SecuritySchemeType.ApiKey,
        In = ParameterLocation.Cookie,
        Name = AuthConstants.CookieName,
        Description = "Session cookie set by POST /api/v1/auth/login, a passkey sign-in or a guest join."
    };

    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        if (!RequiresSession(context))
            return;

        operation.Security =
        [
            new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference(SchemeName, context.Document)] = []
            }
        ];
    }

    private static bool RequiresSession(OperationFilterContext context)
    {
        var metadata = context.ApiDescription.ActionDescriptor.EndpointMetadata;
        if (metadata.OfType<IAuthorizeData>().Any() && !metadata.OfType<IAllowAnonymous>().Any())
            return true;
        return ReachableErrors.Api.From(context.MethodInfo).Any(error => error.Reason == ErrorCodes.HostOnly);
    }
}
