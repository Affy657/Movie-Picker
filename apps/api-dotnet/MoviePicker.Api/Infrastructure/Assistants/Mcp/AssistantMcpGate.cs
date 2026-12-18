using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

public sealed class AssistantMcpGate(RequestDelegate next)
{
    private const int InspectedBodyLimit = 64 * 1024;

    public async Task InvokeAsync(HttpContext context)
    {
        var result = await context.AuthenticateAsync(AssistantBearerHandler.SchemeName);
        context.User = result.Succeeded ? result.Principal : new ClaimsPrincipal(new ClaimsIdentity());
        if (result.Succeeded
            && !AssistantBearerHandler.Allows(context.User, AssistantScopes.Write)
            && await CallsAnActionToolAsync(context.Request))
        {
            await context.ForbidAsync(AssistantBearerHandler.SchemeName);
            return;
        }
        await next(context);
    }

    public static async Task<bool> CallsAnActionToolAsync(HttpRequest request)
    {
        if (!HttpMethods.IsPost(request.Method) || request.ContentLength is > InspectedBodyLimit)
            return false;
        request.EnableBuffering();
        try
        {
            using var body = await JsonDocument.ParseAsync(request.Body, cancellationToken: request.HttpContext.RequestAborted);
            return NamesAnActionTool(body.RootElement);
        }
        catch (JsonException)
        {
            return false;
        }
        finally
        {
            request.Body.Position = 0;
        }
    }

    private static bool NamesAnActionTool(JsonElement message) =>
        message.ValueKind == JsonValueKind.Object
        && message.TryGetProperty("method", out var method)
        && method.ValueKind == JsonValueKind.String
        && method.ValueEquals("tools/call")
        && message.TryGetProperty("params", out var parameters)
        && parameters.ValueKind == JsonValueKind.Object
        && parameters.TryGetProperty("name", out var name)
        && name.ValueKind == JsonValueKind.String
        && AssistantToolNames.Actions.Contains(name.GetString()!);
}
