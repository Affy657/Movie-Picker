using Microsoft.Extensions.Hosting;
using MoviePicker.Api.Application.UseCases.Assistants;

namespace MoviePicker.Api.Infrastructure.Web;

public static class AssistantRequestCookie
{
    public const string Path = "/";

    public static void Issue(HttpContext context, string bindingSecret) =>
        context.Response.Cookies.Append(
            AuthConstants.AssistantRequestCookieName,
            bindingSecret,
            Builder(context).Build(context));

    public static string? Read(HttpContext context) =>
        context.Request.Cookies[AuthConstants.AssistantRequestCookieName];

    public static void Clear(HttpContext context) =>
        context.Response.Cookies.Delete(AuthConstants.AssistantRequestCookieName, Builder(context).Build(context));

    private static CookieBuilder Builder(HttpContext context) =>
        new()
        {
            Name = AuthConstants.AssistantRequestCookieName,
            HttpOnly = true,
            SecurePolicy = IsDevelopment(context) ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always,
            SameSite = SameSiteMode.Lax,
            Path = Path,
            Expiration = AssistantEndpoints.RequestLifetime,
            MaxAge = AssistantEndpoints.RequestLifetime,
            IsEssential = true
        };

    private static bool IsDevelopment(HttpContext context) =>
        context.RequestServices.GetService<IHostEnvironment>()?.IsDevelopment() == true;
}
