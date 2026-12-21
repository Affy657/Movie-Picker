using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class AdminRequirement : IAuthorizationRequirement;

public sealed class AdminRequirementHandler(IAdminDirectory directory) : AuthorizationHandler<AdminRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, AdminRequirement requirement)
    {
        if (AdminSessions.IsSiteSessionOfAnAdmin(context.User, directory))
            context.Succeed(requirement);
        return Task.CompletedTask;
    }
}

public static class AdminSessions
{
    public static bool IsSiteSessionOfAnAdmin(ClaimsPrincipal user, IAdminDirectory directory)
    {
        var identity = user.Identity;
        if (identity is not { IsAuthenticated: true }
            || identity.AuthenticationType != CookieAuthenticationDefaults.AuthenticationScheme
            || GuestPrincipal.IsGuest(user))
            return false;
        return directory.IsAdmin(user.FindFirst(ClaimTypes.NameIdentifier)?.Value);
    }
}
