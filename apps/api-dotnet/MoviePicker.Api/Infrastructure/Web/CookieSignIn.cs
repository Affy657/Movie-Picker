using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GuestAccess;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Web;

public static class CookieSignIn
{
    public static async Task SignInAsync(HttpContext http, string userId, string displayName, string method, TimeProvider clock)
    {
        await RefuseSuspendedAsync(http, userId);
        if (GuestPrincipal.UserIdOf(http.User) is { } guestUserId)
            await http.RequestServices.GetRequiredService<IGuestHandover>().HandOverAsync(guestUserId, userId, AuthSessionKey.Of(http), http.RequestAborted);

        var now = clock.GetUtcNow();
        await http.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            CreatePrincipal(userId, displayName, now, method),
            Properties(now, method));
        await DropTheSessionIfSuspendedMeanwhileAsync(http, userId);
    }

    private static async Task RefuseSuspendedAsync(HttpContext http, string userId)
    {
        if (await IsSuspendedAsync(http, userId))
            throw Errors.AccountSuspended();
    }

    private static async Task DropTheSessionIfSuspendedMeanwhileAsync(HttpContext http, string userId)
    {
        if (!await IsSuspendedAsync(http, userId))
            return;
        if (http.RequestServices.GetService<IAuthSessionInvalidator>() is { } sessions)
            await sessions.InvalidateAllForUserAsync(userId, CancellationToken.None);
        throw Errors.AccountSuspended();
    }

    private static async Task<bool> IsSuspendedAsync(HttpContext http, string userId) =>
        http.RequestServices.GetService<IUserRepository>() is { } users
        && await users.GetByIdAsync(userId, http.RequestAborted) is { Suspension: not null };

    public static Task SignInGuestAsync(HttpContext http, string userId, string displayName, TimeProvider clock)
    {
        var now = clock.GetUtcNow();
        return http.SignInAsync(
            CookieAuthenticationDefaults.AuthenticationScheme,
            CreatePrincipal(userId, displayName, now, method: null),
            Properties(now, method: null));
    }

    private static ClaimsPrincipal CreatePrincipal(string userId, string displayName, DateTimeOffset authenticatedAt, string? method)
    {
        Claim[] claims =
        [
            new(ClaimTypes.NameIdentifier, userId),
            new(ClaimTypes.Name, displayName),
            RecentAuthentication.ClaimFor(authenticatedAt),
            method is null ? GuestPrincipal.Claim() : SessionAuthMethod.ClaimFor(method)
        ];
        var identity = new ClaimsIdentity(claims, CookieAuthenticationDefaults.AuthenticationScheme);
        return new ClaimsPrincipal(identity);
    }

    private static AuthenticationProperties Properties(DateTimeOffset now, string? method)
    {
        var properties = new AuthenticationProperties
        {
            IsPersistent = true,
            ExpiresUtc = now.Add(SessionWindow.SlidingLifetime),
            AllowRefresh = true
        };
        if (method is not null)
            SignInDeviceCookie.RememberMethod(properties, method);
        return properties;
    }
}
