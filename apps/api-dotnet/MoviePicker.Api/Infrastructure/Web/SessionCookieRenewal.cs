using Microsoft.AspNetCore.Authentication.Cookies;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GuestAccess;

namespace MoviePicker.Api.Infrastructure.Web;

public static class SessionCookieRenewal
{
    public static readonly TimeSpan Interval = TimeSpan.FromDays(1);

    public static async Task OnValidatePrincipalAsync(CookieValidatePrincipalContext context)
    {
        var now = (context.Options.TimeProvider ?? TimeProvider.System).GetUtcNow();
        if (context.Properties.IssuedUtc is not { } issuedAt || now - issuedAt < Interval)
            return;

        context.ShouldRenew = true;
        if (GuestPrincipal.UserIdOf(context.Principal) is { } guestUserId)
            await context.HttpContext.RequestServices.GetRequiredService<IUserRepository>()
                .ExtendGuestAsync(guestUserId, now.Add(GuestAccount.Retention), context.HttpContext.RequestAborted);
    }
}
