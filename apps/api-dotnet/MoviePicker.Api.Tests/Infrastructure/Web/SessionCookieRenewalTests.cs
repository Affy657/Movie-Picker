using System.Net;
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

    private const string FirebaseHostingAddress = "142.250.32.37";
    private const string PhoneAddress = "203.0.113.9";

    private static CookieValidatePrincipalContext ContextIssuedAt(
        DateTimeOffset? issuedAt,
        string? peer = null,
        bool writtenThroughTheSite = false,
        string? cookieHeader = null)
    {
        var options = new CookieAuthenticationOptions { TimeProvider = new MovableClock(Now) };
        var scheme = new AuthenticationScheme(
            CookieAuthenticationDefaults.AuthenticationScheme,
            displayName: null,
            handlerType: typeof(CookieAuthenticationHandler));
        var principal = new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, "user-1")], scheme.Name));
        var properties = new AuthenticationProperties { IssuedUtc = issuedAt, ExpiresUtc = Now.AddDays(20) };
        if (writtenThroughTheSite)
            SessionCookieRenewal.RememberWhereWritten(properties, throughTheSite: true);
        var http = new DefaultHttpContext();
        if (peer is not null)
            http.Connection.RemoteIpAddress = IPAddress.Parse(peer);
        if (cookieHeader is not null)
        {
            http.Request.Headers.Cookie = cookieHeader;
            new SessionCookieManager(() => new ReadEverything()).GetRequestCookie(http, AuthConstants.CookieName);
        }
        return new CookieValidatePrincipalContext(
            http,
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
    public async Task CookieReadUnderItsLegacyName_IsWrittenAgainUnderTheNewOne()
    {
        var context = ContextIssuedAt(Now.AddMinutes(-5), cookieHeader: $"{AuthConstants.LegacyCookieName}=session");

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.True(context.ShouldRenew);
    }

    [Fact]
    public async Task CookieWrittenByTheApiHost_IsWrittenAgainOnItsFirstTripThroughTheSite()
    {
        var context = ContextIssuedAt(Now.AddMinutes(-5), FirebaseHostingAddress);

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.True(context.ShouldRenew);
        Assert.True(SessionCookieRenewal.WrittenThroughTheSite(context.Properties));
    }

    [Fact]
    public async Task CookieAlreadyWrittenThroughTheSite_IsLeftAloneWithinTheDay()
    {
        var context = ContextIssuedAt(Now.AddMinutes(-5), FirebaseHostingAddress, writtenThroughTheSite: true);

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.False(context.ShouldRenew);
    }

    [Fact]
    public async Task CookieWrittenAgainByTheApiHost_IsNoLongerMarkedAsWrittenThroughTheSite()
    {
        var context = ContextIssuedAt(Now.AddDays(-2), PhoneAddress, writtenThroughTheSite: true);

        await SessionCookieRenewal.OnValidatePrincipalAsync(context);

        Assert.True(context.ShouldRenew);
        Assert.False(SessionCookieRenewal.WrittenThroughTheSite(context.Properties));
    }

    [Theory]
    [InlineData(FirebaseHostingAddress, true)]
    [InlineData(PhoneAddress, false)]
    public async Task SignIn_RemembersWhetherTheCookieIsWrittenThroughTheSite(string peer, bool throughTheSite)
    {
        var http = new DefaultHttpContext();
        http.Connection.RemoteIpAddress = IPAddress.Parse(peer);
        var scheme = new AuthenticationScheme(
            CookieAuthenticationDefaults.AuthenticationScheme,
            displayName: null,
            handlerType: typeof(CookieAuthenticationHandler));
        var properties = new AuthenticationProperties();
        var context = new CookieSigningInContext(
            http, scheme, new CookieAuthenticationOptions(), new ClaimsPrincipal(new ClaimsIdentity()), properties, new CookieOptions());

        await SessionCookieRenewal.OnSigningInAsync(context);

        Assert.Equal(throughTheSite, SessionCookieRenewal.WrittenThroughTheSite(properties));
    }

    [Fact]
    public void RenewalInterval_StaysWellUnderSafarisSevenDayCookieCap()
    {
        Assert.True(SessionCookieRenewal.Interval < TimeSpan.FromDays(7) / 2);
    }

    private sealed class ReadEverything : ISecureDataFormat<AuthenticationTicket>
    {
        public string Protect(AuthenticationTicket data) => throw new NotSupportedException();

        public string Protect(AuthenticationTicket data, string? purpose) => throw new NotSupportedException();

        public AuthenticationTicket? Unprotect(string? protectedText) => Unprotect(protectedText, null);

        public AuthenticationTicket? Unprotect(string? protectedText, string? purpose) =>
            new(new ClaimsPrincipal(), "Cookies");
    }
}
