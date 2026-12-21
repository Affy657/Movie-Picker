using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class MoviePickerCookieAuthenticationConfigurerTests
{
    private static CookieAuthenticationOptions Configure(
        string environment,
        string webBaseUrl = "https://www.movie-picker.fr",
        string apiBaseUrl = "https://api.movie-picker.fr")
    {
        var configurer = new MoviePickerCookieAuthenticationConfigurer(
            new Mock<ITicketStore>().Object,
            new FakeHostEnvironment { EnvironmentName = environment },
            Options.Create(new MoviePickerOptions { PublicWebBaseUrl = webBaseUrl, PublicApiBaseUrl = apiBaseUrl }));
        var options = new CookieAuthenticationOptions();
        configurer.Configure(CookieAuthenticationDefaults.AuthenticationScheme, options);
        return options;
    }

    [Fact]
    public void Configure_SetsHardenedCookieDefaults()
    {
        var options = Configure(Environments.Production);

        Assert.Equal(AuthConstants.CookieName, options.Cookie.Name);
        Assert.True(options.Cookie.HttpOnly);
        Assert.Equal(AuthConstants.SessionLifetime, options.ExpireTimeSpan);
        Assert.True(options.SlidingExpiration);
        Assert.NotNull(options.SessionStore);
    }

    [Fact]
    public void Configure_NamesTheSessionCookieForFirebaseHosting()
    {
        var options = Configure(Environments.Production);

        Assert.Equal("__session", options.Cookie.Name);
    }

    [Fact]
    public void Configure_SharesTheSessionCookieBetweenTheSiteAndTheApi()
    {
        var options = Configure(Environments.Production);

        Assert.Equal("movie-picker.fr", options.Cookie.Domain);
        Assert.IsType<SessionCookieManager>(options.CookieManager);
    }

    [Fact]
    public void Configure_Development_KeepsAHostOnlySessionCookie()
    {
        var options = Configure(Environments.Development);

        Assert.Null(options.Cookie.Domain);
        Assert.IsType<SessionCookieManager>(options.CookieManager);
    }

    [Fact]
    public void Configure_StagingHosts_ShareTheSessionCookieUnderTheStagingDomain()
    {
        var options = Configure(Environments.Production, "https://staging.movie-picker.fr", "https://api.staging.movie-picker.fr");

        Assert.Equal("staging.movie-picker.fr", options.Cookie.Domain);
    }

    [Fact]
    public void Configure_KeepsTheSessionCookieOnTheApiSoTheCdnPathsCarryNone()
    {
        var options = Configure(Environments.Production);

        Assert.Equal("/api/v1", options.Cookie.Path);
    }

    [Fact]
    public void Configure_StagingHosts_ScopeTheSessionCookieUnderALongerPathSoItIsSentBeforeTheProductionOne()
    {
        var options = Configure(Environments.Production, "https://staging.movie-picker.fr", "https://api.staging.movie-picker.fr");

        Assert.Equal("/api/v1/", options.Cookie.Path);
    }

    [Fact]
    public void Configure_Development_KeepsTheSessionCookieOnTheWholeHost()
    {
        var options = Configure(Environments.Development);

        Assert.Equal("/", options.Cookie.Path);
    }

    [Fact]
    public void Configure_RemembersTheDeviceAndWhereTheCookieIsWrittenOnEverySignIn()
    {
        var options = Configure(Environments.Production);

        Assert.Equal(SessionCookieRenewal.OnSigningInAsync, options.Events.OnSigningIn);
    }

    [Fact]
    public void Configure_WritesTheSessionCookieAgainEveryDayOfUse()
    {
        var options = Configure(Environments.Production);

        Assert.Equal(SessionCookieRenewal.OnValidatePrincipalAsync, options.Events.OnValidatePrincipal);
    }

    [Fact]
    public void Configure_Development_UsesLaxSameAsRequestCookie()
    {
        var options = Configure(Environments.Development);

        Assert.Equal(CookieSecurePolicy.SameAsRequest, options.Cookie.SecurePolicy);
        Assert.Equal(SameSiteMode.Lax, options.Cookie.SameSite);
    }

    [Fact]
    public void Configure_Production_UsesAlwaysSecureLaxCookie()
    {
        var options = Configure(Environments.Production);

        Assert.Equal(CookieSecurePolicy.Always, options.Cookie.SecurePolicy);
        Assert.Equal(SameSiteMode.Lax, options.Cookie.SameSite);
    }

    [Fact]
    public void Configure_OtherScheme_IsIgnored()
    {
        var configurer = new MoviePickerCookieAuthenticationConfigurer(
            new Mock<ITicketStore>().Object,
            new FakeHostEnvironment(),
            Options.Create(new MoviePickerOptions()));
        var options = new CookieAuthenticationOptions();

        configurer.Configure("Bearer", options);

        Assert.NotEqual(AuthConstants.CookieName, options.Cookie.Name);
        Assert.Null(options.SessionStore);
    }

    [Fact]
    public async Task OnRedirectToLogin_Returns401Json()
    {
        var options = Configure(Environments.Production);
        var (context, readBody) = CreateRedirectContext(options);

        await options.Events.OnRedirectToLogin(context);

        Assert.Equal(StatusCodes.Status401Unauthorized, context.Response.StatusCode);
        Assert.Equal("application/json", context.Response.ContentType);
        var body = readBody();
        Assert.Contains("\"code\":401", body);
        Assert.Contains("\"reason\":\"unauthorized\"", body);
    }

    [Fact]
    public async Task OnRedirectToAccessDenied_Returns403Json()
    {
        var options = Configure(Environments.Production);
        var (context, readBody) = CreateRedirectContext(options);

        await options.Events.OnRedirectToAccessDenied(context);

        Assert.Equal(StatusCodes.Status403Forbidden, context.Response.StatusCode);
        Assert.Equal("application/json", context.Response.ContentType);
        Assert.Contains("\"code\":403", readBody());
    }

    private static (RedirectContext<CookieAuthenticationOptions> Context, Func<string> ReadBody) CreateRedirectContext(
        CookieAuthenticationOptions options)
    {
        var http = new DefaultHttpContext();
        var body = new MemoryStream();
        http.Response.Body = body;
        var scheme = new AuthenticationScheme(
            CookieAuthenticationDefaults.AuthenticationScheme,
            displayName: null,
            handlerType: typeof(CookieAuthenticationHandler));
        var context = new RedirectContext<CookieAuthenticationOptions>(
            http, scheme, options, new AuthenticationProperties(), "/login");

        string ReadBody()
        {
            body.Seek(0, SeekOrigin.Begin);
            return new StreamReader(body).ReadToEnd();
        }

        return (context, ReadBody);
    }
}
