using Microsoft.AspNetCore.Authentication.Cookies;

namespace MoviePicker.Api.Infrastructure.Web;

public static class SessionCookieRenewal
{
    public static readonly TimeSpan Interval = TimeSpan.FromDays(1);

    public static Task OnValidatePrincipalAsync(CookieValidatePrincipalContext context)
    {
        var now = (context.Options.TimeProvider ?? TimeProvider.System).GetUtcNow();
        if (context.Properties.IssuedUtc is { } issuedAt && now - issuedAt >= Interval)
            context.ShouldRenew = true;
        return Task.CompletedTask;
    }
}
