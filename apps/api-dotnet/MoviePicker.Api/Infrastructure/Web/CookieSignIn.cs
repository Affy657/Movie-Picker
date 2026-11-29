using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace MoviePicker.Api.Infrastructure.Web;

public static class CookieSignIn
{
    public static Task SignInAsync(HttpContext http, string userId, string displayName, string method, TimeProvider clock)
    {
        var now = clock.GetUtcNow();
        return http.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            CreatePrincipal(userId, displayName, now),
            Properties(now, method));
    }

    private static ClaimsPrincipal CreatePrincipal(string userId, string displayName, DateTimeOffset authenticatedAt)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId),
            new(ClaimTypes.Name, displayName),
            RecentAuthentication.ClaimFor(authenticatedAt)
        };
        var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
        return new ClaimsPrincipal(identity);
    }

    private static AuthenticationProperties Properties(DateTimeOffset now, string method)
    {
        var properties = new AuthenticationProperties
        {
            IsPersistent = true,
            ExpiresUtc = now.Add(AuthConstants.SessionLifetime),
            AllowRefresh = true
        };
        SignInDeviceCookie.RememberMethod(properties, method);
        return properties;
    }
}
