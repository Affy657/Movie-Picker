using System.Diagnostics;
using MoviePicker.Api.Application.UseCases.Shared;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class StructuredHttpRequestLoggingMiddleware(
    RequestDelegate next,
    ILogger<StructuredHttpRequestLoggingMiddleware> logger)
{
    private static readonly PathString HealthPath = new("/health");

    private static LogLevel LevelFor(PathString path, int statusCode)
    {
        if (statusCode == StatusCodes.Status304NotModified)
            return LogLevel.Debug;
        return path.StartsWithSegments(HealthPath) && statusCode < StatusCodes.Status400BadRequest
            ? LogLevel.Debug
            : LogLevel.Information;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var sw = Stopwatch.StartNew();
        var failed = false;
        try
        {
            await next(context);
        }
        catch
        {
            failed = true;
            throw;
        }
        finally
        {
            sw.Stop();
            var endpoint = context.GetEndpoint()?.DisplayName;
            var routeKind = ObservabilityRouteKind.ForPath(context.Request.Path);
            var statusCode = failed && !context.Response.HasStarted ? StatusCodes.Status500InternalServerError : context.Response.StatusCode;
            logger.Log(
                LevelFor(context.Request.Path, statusCode),
                "HTTP {HttpMethod} {Path}{QueryString} → {StatusCode} en {ElapsedMs} ms ({Endpoint}) [kind={ApiRouteKind}, caller={Caller}]",
                LogText.SingleLine(context.Request.Method),
                LogText.SingleLine(SensitiveQueryRedaction.RedactPath(context.Request.Path.Value)),
                LogText.SingleLine(SensitiveQueryRedaction.RedactQueryString(context.Request.QueryString.Value)),
                statusCode,
                sw.ElapsedMilliseconds,
                endpoint ?? "n/a",
                routeKind,
                context.User.Identity?.IsAuthenticated == true ? "account" : "anonymous");
        }
    }
}
