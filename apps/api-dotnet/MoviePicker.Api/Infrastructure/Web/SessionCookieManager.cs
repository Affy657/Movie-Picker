using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Net.Http.Headers;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class SessionCookieManager : ICookieManager
{
    private static readonly object LegacyCookieReadKey = new();
    private static readonly PathString WholeSite = new("/");

    private readonly Func<ISecureDataFormat<AuthenticationTicket>?> _ticketFormat;

    public SessionCookieManager(Func<ISecureDataFormat<AuthenticationTicket>?> ticketFormat) =>
        _ticketFormat = ticketFormat;

    public static bool ReadTheLegacyCookie(HttpContext context) =>
        context.Items.ContainsKey(LegacyCookieReadKey);

    public string? GetRequestCookie(HttpContext context, string key)
    {
        var format = _ticketFormat();
        var opened = ValuesNamed(context.Request, key).FirstOrDefault(value => Opens(format, value));
        if (opened is not null)
            return opened;

        var legacy = ValuesNamed(context.Request, AuthConstants.LegacyCookieName).FirstOrDefault(value => Opens(format, value));
        if (legacy is not null)
            context.Items[LegacyCookieReadKey] = true;
        return legacy;
    }

    public void AppendResponseCookie(HttpContext context, string key, string? value, CookieOptions options)
    {
        ExpireTheWholeSiteCookie(context, key, options);
        context.Response.Cookies.Append(key, value ?? string.Empty, options);
        if (!FirebaseHostingRelay.Carries(context))
            ForTheLegacyCookie(context, options, hostOnly => context.Response.Cookies.Append(AuthConstants.LegacyCookieName, value ?? string.Empty, hostOnly));
    }

    public void DeleteCookie(HttpContext context, string key, CookieOptions options)
    {
        ExpireTheWholeSiteCookie(context, key, options);
        context.Response.Cookies.Delete(key, options);
        ForTheLegacyCookie(context, options, hostOnly => context.Response.Cookies.Delete(AuthConstants.LegacyCookieName, hostOnly));
    }

    private static bool Opens(ISecureDataFormat<AuthenticationTicket>? format, string value) =>
        format is null || format.Unprotect(value) is not null;

    private static IEnumerable<string> ValuesNamed(HttpRequest request, string name) =>
        CookieHeaderValue.TryParseList([.. request.Headers.Cookie.OfType<string>()], out var cookies)
            ? cookies.Where(cookie => cookie.Name.Equals(name, StringComparison.Ordinal) && cookie.Value.Length > 0)
                .Select(cookie => Uri.UnescapeDataString(cookie.Value.ToString()))
            : [];

    private static void ExpireTheWholeSiteCookie(HttpContext context, string key, CookieOptions options)
    {
        if (options.Path is null || options.Path == WholeSite.Value)
            return;

        var path = options.Path;
        options.Path = WholeSite.Value;
        try
        {
            context.Response.Cookies.Delete(key, options);
        }
        finally
        {
            options.Path = path;
        }
    }

    private static void ForTheLegacyCookie(HttpContext context, CookieOptions options, Action<CookieOptions> write) =>
        ForTheApiHostOnly(options, hostOnly =>
        {
            ExpireTheWholeSiteCookie(context, AuthConstants.LegacyCookieName, hostOnly);
            write(hostOnly);
        });

    private static void ForTheApiHostOnly(CookieOptions options, Action<CookieOptions> write)
    {
        var domain = options.Domain;
        options.Domain = null;
        try
        {
            write(options);
        }
        finally
        {
            options.Domain = domain;
        }
    }
}
