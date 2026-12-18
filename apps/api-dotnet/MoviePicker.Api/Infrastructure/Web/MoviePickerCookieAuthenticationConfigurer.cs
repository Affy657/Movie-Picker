using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Configuration;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class MoviePickerCookieAuthenticationConfigurer : IConfigureNamedOptions<CookieAuthenticationOptions>
{
    private readonly ITicketStore _ticketStore;
    private readonly IHostEnvironment _environment;
    private readonly MoviePickerOptions _publicUrls;

    public MoviePickerCookieAuthenticationConfigurer(
        ITicketStore ticketStore,
        IHostEnvironment environment,
        IOptions<MoviePickerOptions> publicUrls)
    {
        _ticketStore = ticketStore;
        _environment = environment;
        _publicUrls = publicUrls.Value;
    }

    public void Configure(string? name, CookieAuthenticationOptions options)
    {
        if (name != CookieAuthenticationDefaults.AuthenticationScheme)
            return;

        options.Cookie.Name = AuthConstants.CookieName;
        options.SessionStore = _ticketStore;
        options.Cookie.HttpOnly = true;
        options.Cookie.Path = "/";
        options.CookieManager = new SessionCookieManager(() => options.TicketDataFormat);
        options.ExpireTimeSpan = AuthConstants.SessionLifetime;
        options.SlidingExpiration = true;

        if (_environment.IsDevelopment())
        {
            options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
            options.Cookie.SameSite = SameSiteMode.Lax;
        }
        else
        {
            options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.Domain = SessionCookieDomain.Of(_publicUrls.ResolvedWebBaseUrl(), _publicUrls.ResolvedApiBaseUrl());
            if (SessionCookieDomain.ApiPathFor(options.Cookie.Domain) is { } apiPath)
                options.Cookie.Path = apiPath;
        }

        options.Events.OnSigningIn = SessionCookieRenewal.OnSigningInAsync;
        options.Events.OnValidatePrincipal = SessionCookieRenewal.OnValidatePrincipalAsync;
        options.Events.OnRedirectToLogin = async ctx =>
        {
            ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
            ctx.Response.ContentType = "application/json";
            await ctx.Response.WriteAsync(GenericApiErrors.Json(ctx.HttpContext, StatusCodes.Status401Unauthorized));
        };
        options.Events.OnRedirectToAccessDenied = async ctx =>
        {
            ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
            ctx.Response.ContentType = "application/json";
            await ctx.Response.WriteAsync(GenericApiErrors.Json(ctx.HttpContext, StatusCodes.Status403Forbidden));
        };
    }

    public void Configure(CookieAuthenticationOptions options) =>
        Configure(CookieAuthenticationDefaults.AuthenticationScheme, options);
}
