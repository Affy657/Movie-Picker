using Microsoft.Net.Http.Headers;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class CdnPublicPathsMiddleware(RequestDelegate next)
{
    public Task InvokeAsync(HttpContext context)
    {
        if (CdnPublicPaths.Resolve(context.Request.Method, context.Request.Path) is { } route)
        {
            context.Request.Path = route.ApiPath;
            context.Request.Headers.Remove(HeaderNames.Cookie);
            context.Request.Headers.Remove(HeaderNames.Authorization);
            if (route.Language is { } language)
                context.Request.Headers.AcceptLanguage = language;
        }

        return next(context);
    }
}
