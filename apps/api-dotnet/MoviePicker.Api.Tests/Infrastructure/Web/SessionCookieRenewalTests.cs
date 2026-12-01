using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class SessionCookieRenewalTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 1, 19, 0, 0, TimeSpan.Zero);

    private static CookieValidatePrincipalContext ContextIssuedAt(DateTimeOffset? issuedAt)
    {
        var options = new CookieAuthenticationOptions { TimeProvider = new MovableClock(Now) };
        var scheme = new AuthenticationScheme(
            CookieAuthenticationDefaults.AuthenticationScheme,
            displayName: null,
            handlerType: typeof(CookieAuthenticationHandler));
        var principal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, "user-1")], scheme.Name));
        var properties = new AuthenticationProperties { IssuedUtc = issuedAt, ExpiresUtc = Now.AddDays(20) };
        return new CookieValidatePrincipalContext(
            new DefaultHttpContext(),
            scheme,
            options,
            new AuthenticationTicket(principal, properties, scheme.Name));
    }

    [Theory]
    [InlineData(24 * 60)]
    [InlineData(6 * 24 * 60)]
    [InlineData(14 * 24 * 60)]
    public async Task CookieWrittenADayAgoOrMore_IsWrittenAgain(int minutesAgo)
    {
        var context = ContextIssuedAt(Now.AddMinutes(-minutesAgo));

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.True(context.ShouldRenew);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(23 * 60 + 59)]
    public async Task CookieWrittenWithinTheDay_IsLeftAlone(int minutesAgo)
    {
        var context = ContextIssuedAt(Now.AddMinutes(-minutesAgo));

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.False(context.ShouldRenew);
    }

    [Fact]
    public async Task CookieWithoutIssueDate_IsLeftAlone()
    {
        var context = ContextIssuedAt(null);

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.False(context.ShouldRenew);
    }

    [Fact]
    public void RenewalInterval_StaysWellUnderSafarisSevenDayCookieCap()
    {
        Assert.True(SessionCookieRenewal.Interval < TimeSpan.FromDays(7) / 2);
    }
}
