using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GuestAccess;

namespace MoviePicker.Api.Infrastructure.Web;

public static class SessionCookieRenewal
{
    public static readonly TimeSpan Interval = TimeSpan.FromDays(1);

    private const string WrittenThroughTheSiteKey = "mp:written-through-site";

    public static bool WrittenThroughTheSite(AuthenticationProperties properties) =>
        properties.Items.ContainsKey(WrittenThroughTheSiteKey);

    public static void RememberWhereWritten(AuthenticationProperties properties, bool throughTheSite)
    {
        if (throughTheSite)
            properties.Items[WrittenThroughTheSiteKey] = "1";
        else
            properties.Items.Remove(WrittenThroughTheSiteKey);
    }

    public static Task OnSigningInAsync(CookieSigningInContext context)
    {
        RememberWhereWritten(context.Properties, FirebaseHostingRelay.Carries(context.HttpContext));
        return SignInDeviceCookie.OnSigningInAsync(context);
    }

    public static async Task OnValidatePrincipalAsync(CookieValidatePrincipalContext context)
    {
        var now = (context.Options.TimeProvider ?? TimeProvider.System).GetUtcNow();
        var throughTheSite = FirebaseHostingRelay.Carries(context.HttpContext);
        var due = context.Properties.IssuedUtc is { } issuedAt && now - issuedAt >= Interval;
        var firstTripThroughTheSite = throughTheSite && !WrittenThroughTheSite(context.Properties);
        if (!due && !firstTripThroughTheSite && !SessionCookieManager.ReadTheLegacyCookie(context.HttpContext))
            return;

        context.ShouldRenew = true;
        RememberWhereWritten(context.Properties, throughTheSite);
        if (due && GuestPrincipal.UserIdOf(context.Principal) is { } guestUserId)
            await context.HttpContext.RequestServices.GetRequiredService<IUserRepository>()
                .ExtendGuestAsync(guestUserId, now.Add(GuestAccount.Retention), context.HttpContext.RequestAborted);
    }
}
