using System.Security.Claims;
using Microsoft.AspNetCore.Mvc.Filters;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Web;

[AttributeUsage(AttributeTargets.Method)]
public sealed class AdminWriteAttribute : Attribute;

[AttributeUsage(AttributeTargets.Method)]
public sealed class AdminReadThroughPostAttribute : Attribute;

public sealed class AdminConsoleGateFilter(
    IRecordAdminConsoleDenialHandler denials,
    TimeProvider clock,
    IHostEnvironment environment) : IAsyncActionFilter
{
    private const string FetchSiteHeader = "Sec-Fetch-Site";
    private const string UnknownMethod = "unknown";

    private static readonly HashSet<string> SiteOwnFetchSites = new(StringComparer.Ordinal) { "same-origin", "none" };

    private static readonly HashSet<string> DevelopmentFetchSites = new(StringComparer.Ordinal) { "same-origin", "same-site", "none" };

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var metadata = context.ActionDescriptor.EndpointMetadata;
        if (AuthPolicies.RequiresAdmin(metadata))
            await GuardAsync(context.HttpContext, metadata.OfType<AdminWriteAttribute>().Any());
        await next();
    }

    private async Task GuardAsync(HttpContext http, bool isWrite)
    {
        var accepted = environment.IsDevelopment() ? DevelopmentFetchSites : SiteOwnFetchSites;
        if (http.Request.Headers.TryGetValue(FetchSiteHeader, out var fetchSite)
            && !accepted.Contains(fetchSite.ToString()))
            throw Errors.CrossSiteRequestRefused();

        var user = http.User;
        if (!SessionAuthMethod.IsPasskey(user))
        {
            var userId = user.FindFirstValue(ClaimTypes.NameIdentifier)!;
            var method = SessionAuthMethod.MethodOf(user);
            await denials.HandleAsync(userId, method, SessionKeyOf(user, userId, method), http.RequestAborted);
            throw Errors.AdminPasskeyRequired(method ?? UnknownMethod);
        }

        if (isWrite && !RecentAuthentication.IsRecent(user, clock.GetUtcNow()))
            throw Errors.ReauthenticationRequired();
    }

    private static string SessionKeyOf(ClaimsPrincipal user, string userId, string? method) =>
        string.Join('|', userId, method ?? UnknownMethod, user.FindFirstValue(RecentAuthentication.AuthenticatedAtClaimType) ?? string.Empty);
}
