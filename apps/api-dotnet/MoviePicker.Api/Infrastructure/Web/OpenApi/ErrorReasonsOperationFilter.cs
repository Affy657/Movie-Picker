using System.Globalization;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.OpenApi;
using MoviePicker.Api.Domain.Exceptions;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

public sealed class ErrorReasonsOperationFilter : IOperationFilter
{
    public const string ExtensionName = "x-error-reasons";

    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        operation.Responses ??= [];
        foreach (var group in ReasonsOf(context).GroupBy(reason => reason.Status))
        {
            var status = group.Key.ToString(CultureInfo.InvariantCulture);
            if (!operation.Responses.TryGetValue(status, out var declared))
            {
                declared = new OpenApiResponse { Description = ReasonPhrases.GetReasonPhrase(group.Key) };
                operation.Responses[status] = declared;
            }

            if (declared is not OpenApiResponse response)
                continue;
            var reasons = group.Select(reason => reason.Reason).Distinct().Order(StringComparer.Ordinal);
            response.Extensions ??= new Dictionary<string, IOpenApiExtension>(StringComparer.Ordinal);
            response.Extensions[ExtensionName] = new JsonNodeExtension(new JsonArray([.. ServedValues.AsEnum(reasons)]));
        }
    }

    public static IEnumerable<ErrorReason> ReasonsOf(OperationFilterContext context)
    {
        var metadata = context.ApiDescription.ActionDescriptor.EndpointMetadata;
        var reasons = new List<ErrorReason>(ReachableErrors.Api.From(context.MethodInfo));
        if (AuthPolicies.RequiresAdmin(metadata))
            reasons.AddRange(AdminConsoleReasons(metadata, context.ApiDescription.HttpMethod));
        else if (metadata.OfType<IAuthorizeData>().Any() && !metadata.OfType<IAllowAnonymous>().Any())
            reasons.Add(new ErrorReason(StatusCodes.Status401Unauthorized, ErrorCodes.Unauthorized));
        if (metadata.OfType<EnableRateLimitingAttribute>().Any() || metadata.OfType<SharedRateLimitAttribute>().Any())
            reasons.Add(new ErrorReason(StatusCodes.Status429TooManyRequests, ErrorCodes.RateLimited));
        if (context.ApiDescription.ParameterDescriptions.Any(parameter => parameter.Source == BindingSource.Body))
            reasons.Add(new ErrorReason(StatusCodes.Status400BadRequest, ErrorCodes.ValidationFailed));
        return reasons;
    }

    private static IEnumerable<ErrorReason> AdminConsoleReasons(IList<object> metadata, string? httpMethod)
    {
        if (AdminJsonBodyFilter.RequiresJsonBody(httpMethod))
            yield return new ErrorReason(StatusCodes.Status400BadRequest, ErrorCodes.JsonBodyRequired);
        yield return new ErrorReason(StatusCodes.Status404NotFound, ErrorCodes.NotFound);
        yield return new ErrorReason(StatusCodes.Status403Forbidden, ErrorCodes.Forbidden);
        yield return new ErrorReason(StatusCodes.Status403Forbidden, ErrorCodes.AdminPasskeyRequired);
        if (metadata.OfType<AdminWriteAttribute>().Any())
            yield return new ErrorReason(StatusCodes.Status403Forbidden, ErrorCodes.ReauthenticationRequired);
    }
}
