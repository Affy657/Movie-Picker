using System.Net;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Net.Http.Headers;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class SessionCookieManagerTests
{
    private const string OurTicket = "ours-session";
    private const string OtherStageTicket = "foreign-session";
    private const string FirebaseHostingAddress = "142.250.32.37";

    private sealed class TicketsSignedHere : ISecureDataFormat<AuthenticationTicket>
    {
        public string Protect(AuthenticationTicket data) => throw new NotSupportedException();

        public string Protect(AuthenticationTicket data, string? purpose) => throw new NotSupportedException();

        public AuthenticationTicket? Unprotect(string? protectedText) => Unprotect(protectedText, null);

        public AuthenticationTicket? Unprotect(string? protectedText, string? purpose) =>
            protectedText?.StartsWith("ours", StringComparison.Ordinal) == true
                ? new AuthenticationTicket(new ClaimsPrincipal(), "Cookies")
                : null;
    }

    private static readonly SessionCookieManager Manager = new(() => new TicketsSignedHere());

    private static DefaultHttpContext RequestWithCookies(string cookieHeader, string? peer = null)
    {
        var http = new DefaultHttpContext();
        http.Request.Headers.Cookie = cookieHeader;
        if (peer is not null)
            http.Connection.RemoteIpAddress = IPAddress.Parse(peer);
        return http;
    }

    private static IList<SetCookieHeaderValue> SetCookiesOf(HttpContext http) =>
        SetCookieHeaderValue.ParseList(http.Response.Headers.SetCookie.ToList()!);

    private static CookieOptions SessionCookieOptions() =>
        new() { Domain = "movie-picker.fr", Path = "/", HttpOnly = true, Secure = true, SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Lax };

    [Fact]
    public void SessionCookie_IsTheOneRead()
    {
        var http = RequestWithCookies($"{AuthConstants.CookieName}={OurTicket}");

        Assert.Equal(OurTicket, Manager.GetRequestCookie(http, AuthConstants.CookieName));
        Assert.False(SessionCookieManager.ReadTheLegacyCookie(http));
    }

    [Fact]
    public void SessionCookieOfAnotherStageSentFirst_IsSkippedForTheOneSignedHere()
    {
        var http = RequestWithCookies(
            $"{AuthConstants.CookieName}={OtherStageTicket}; {AuthConstants.CookieName}={OurTicket}");

        Assert.Equal(OurTicket, Manager.GetRequestCookie(http, AuthConstants.CookieName));
    }

    [Fact]
    public void OnlyTheLegacyCookie_IsReadAndRemembered()
    {
        var http = RequestWithCookies($"{AuthConstants.LegacyCookieName}={OurTicket}");

        Assert.Equal(OurTicket, Manager.GetRequestCookie(http, AuthConstants.CookieName));
        Assert.True(SessionCookieManager.ReadTheLegacyCookie(http));
    }

    [Fact]
    public void SessionCookieOfAnotherStageBesideTheLegacyCookie_FallsBackToTheLegacyCookie()
    {
        var http = RequestWithCookies(
            $"{AuthConstants.CookieName}={OtherStageTicket}; {AuthConstants.LegacyCookieName}={OurTicket}");

        Assert.Equal(OurTicket, Manager.GetRequestCookie(http, AuthConstants.CookieName));
        Assert.True(SessionCookieManager.ReadTheLegacyCookie(http));
    }

    [Fact]
    public void NoSessionCookie_ReadsNothing()
    {
        var http = RequestWithCookies("theme=dark");

        Assert.Null(Manager.GetRequestCookie(http, AuthConstants.CookieName));
    }

    [Fact]
    public void OnlyCookiesOfAnotherStage_ReadNothing()
    {
        var http = RequestWithCookies($"{AuthConstants.CookieName}={OtherStageTicket}");

        Assert.Null(Manager.GetRequestCookie(http, AuthConstants.CookieName));
    }

    [Fact]
    public void WrittenOnADirectCall_SetsTheSessionCookieAndTheLegacyOneForTheApiHost()
    {
        var http = RequestWithCookies(string.Empty);

        Manager.AppendResponseCookie(http, AuthConstants.CookieName, OurTicket, SessionCookieOptions());

        var cookies = SetCookiesOf(http);
        var session = Assert.Single(cookies, c => c.Name == AuthConstants.CookieName);
        Assert.Equal("movie-picker.fr", session.Domain.ToString());
        Assert.Equal(OurTicket, session.Value.ToString());
        var legacy = Assert.Single(cookies, c => c.Name == AuthConstants.LegacyCookieName);
        Assert.Equal(0, legacy.Domain.Length);
        Assert.Equal(OurTicket, legacy.Value.ToString());
        Assert.True(legacy.HttpOnly);
        Assert.True(legacy.Secure);
    }

    [Fact]
    public void WrittenThroughTheSite_SetsOnlyTheSessionCookie()
    {
        var http = RequestWithCookies(string.Empty, FirebaseHostingAddress);

        Manager.AppendResponseCookie(http, AuthConstants.CookieName, OurTicket, SessionCookieOptions());

        var cookie = Assert.Single(SetCookiesOf(http));
        Assert.Equal(AuthConstants.CookieName, cookie.Name.ToString());
    }

    [Fact]
    public void Deleted_RemovesTheSessionCookieAndTheLegacyOne()
    {
        var http = RequestWithCookies(string.Empty);

        Manager.DeleteCookie(http, AuthConstants.CookieName, SessionCookieOptions());

        var cookies = SetCookiesOf(http);
        Assert.Contains(cookies, c => c.Name == AuthConstants.CookieName && c.Domain == "movie-picker.fr" && c.Expires < DateTimeOffset.UtcNow);
        Assert.Contains(cookies, c => c.Name == AuthConstants.LegacyCookieName && c.Domain.Length == 0 && c.Expires < DateTimeOffset.UtcNow);
    }

    private static CookieOptions ApiPathCookieOptions() =>
        new() { Domain = "movie-picker.fr", Path = "/api/v1", HttpOnly = true, Secure = true, SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Lax };

    [Fact]
    public void WrittenOnTheApiPath_AlsoExpiresTheSessionCookieOnceWrittenForTheWholeSite()
    {
        var http = RequestWithCookies(string.Empty, FirebaseHostingAddress);

        Manager.AppendResponseCookie(http, AuthConstants.CookieName, OurTicket, ApiPathCookieOptions());

        var cookies = SetCookiesOf(http).Where(c => c.Name == AuthConstants.CookieName).ToList();
        Assert.Equal(2, cookies.Count);
        Assert.Contains(cookies, c => c.Path == "/api/v1" && c.Value == OurTicket && c.Domain == "movie-picker.fr");
        Assert.Contains(cookies, c => c.Path == "/" && c.Domain == "movie-picker.fr" && c.Expires < DateTimeOffset.UtcNow);
    }

    [Fact]
    public void WrittenForTheWholeSite_ExpiresNothing()
    {
        var http = RequestWithCookies(string.Empty, FirebaseHostingAddress);

        Manager.AppendResponseCookie(http, AuthConstants.CookieName, OurTicket, SessionCookieOptions());

        Assert.DoesNotContain(SetCookiesOf(http), c => c.Expires < DateTimeOffset.UtcNow);
    }

    [Fact]
    public void DeletedOnTheApiPath_AlsoExpiresTheSessionCookieOnceWrittenForTheWholeSite()
    {
        var http = RequestWithCookies(string.Empty, FirebaseHostingAddress);

        Manager.DeleteCookie(http, AuthConstants.CookieName, ApiPathCookieOptions());

        var expired = SetCookiesOf(http).Where(c => c.Name == AuthConstants.CookieName && c.Expires < DateTimeOffset.UtcNow).ToList();
        Assert.Contains(expired, c => c.Path == "/api/v1");
        Assert.Contains(expired, c => c.Path == "/");
    }

    [Fact]
    public void DeletedOnTheApiHost_AlsoExpiresTheLegacyCookieOnceWrittenForTheWholeSite()
    {
        var http = RequestWithCookies(string.Empty);

        Manager.DeleteCookie(http, AuthConstants.CookieName, ApiPathCookieOptions());

        var expired = SetCookiesOf(http).Where(c => c.Name == AuthConstants.LegacyCookieName && c.Expires < DateTimeOffset.UtcNow).ToList();
        Assert.Contains(expired, c => c.Path == "/api/v1" && c.Domain.Length == 0);
        Assert.Contains(expired, c => c.Path == "/" && c.Domain.Length == 0);
    }

    [Fact]
    public void WrittenOnTheApiHost_AlsoExpiresTheLegacyCookieOnceWrittenForTheWholeSite()
    {
        var http = RequestWithCookies(string.Empty);

        Manager.AppendResponseCookie(http, AuthConstants.CookieName, OurTicket, ApiPathCookieOptions());

        var legacy = SetCookiesOf(http).Where(c => c.Name == AuthConstants.LegacyCookieName).ToList();
        Assert.Contains(legacy, c => c.Path == "/api/v1" && c.Value == OurTicket && c.Domain.Length == 0);
        Assert.Contains(legacy, c => c.Path == "/" && c.Domain.Length == 0 && c.Expires < DateTimeOffset.UtcNow);
    }
}
