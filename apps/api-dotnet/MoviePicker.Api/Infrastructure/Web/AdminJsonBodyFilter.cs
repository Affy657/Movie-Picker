using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Net.Http.Headers;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class AdminJsonBodyFilter : IAsyncResourceFilter
{
    private const string JsonMediaType = "application/json";

    public static bool RequiresJsonBody(string? httpMethod) =>
        httpMethod is not null && !HttpMethods.IsGet(httpMethod) && !HttpMethods.IsHead(httpMethod);

    public async Task OnResourceExecutionAsync(ResourceExecutingContext context, ResourceExecutionDelegate next)
    {
        var http = context.HttpContext;
        if (!AuthPolicies.RequiresAdmin(context.ActionDescriptor.EndpointMetadata)
            || !RequiresJsonBody(http.Request.Method)
            || IsJson(http.Request.ContentType))
        {
            await next();
            return;
        }

        var refusal = Errors.JsonBodyRequired();
        context.Result = new JsonResult(
            ApiErrorResponse.FromHttpContext(http, StatusCodes.Status400BadRequest, refusal.Message, refusal.Reason))
        {
            StatusCode = StatusCodes.Status400BadRequest
        };
    }

    private static bool IsJson(string? contentType) =>
        MediaTypeHeaderValue.TryParse(contentType, out var parsed)
        && parsed.MediaType.Equals(JsonMediaType, StringComparison.OrdinalIgnoreCase);
}
