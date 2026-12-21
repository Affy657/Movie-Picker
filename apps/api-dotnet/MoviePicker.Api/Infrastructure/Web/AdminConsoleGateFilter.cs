using System.Security.Claims;
using Microsoft.AspNetCore.Mvc.Filters;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Web;

[AttributeUsage(AttributeTargets.Method)]
public sealed class AdminWriteAttribute : Attribute;

public sealed class AdminConsoleGateFilter(IRecordAdminConsoleDenialHandler denials, TimeProvider clock) : IAsyncActionFilter
{
    private const string FetchSiteHeader = "Sec-Fetch-Site";

    private static readonly HashSet<string> SiteOwnFetchSites = new(StringComparer.Ordinal) { "same-origin", "same-site", "none" };

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var metadata = context.ActionDescriptor.EndpointMetadata;
        if (AuthPolicies.RequiresAdmin(metadata))
            await GuardAsync(context.HttpContext, metadata.OfType<AdminWriteAttribute>().Any());
        await next();
    }

    private async Task GuardAsync(HttpContext http, bool isWrite)
    {
        if (http.Request.Headers.TryGetValue(FetchSiteHeader, out var fetchSite)
            && !SiteOwnFetchSites.Contains(fetchSite.ToString()))
            throw Errors.CrossSiteRequestRefused();

        var user = http.User;
        if (!SessionAuthMethod.IsPasskey(user))
        {
            await denials.HandleAsync(user.FindFirstValue(ClaimTypes.NameIdentifier)!, SessionAuthMethod.MethodOf(user), http.RequestAborted);
            throw Errors.AdminPasskeyRequired();
        }

        if (isWrite && !RecentAuthentication.IsRecent(user, clock.GetUtcNow()))
            throw Errors.ReauthenticationRequired();
    }
}
