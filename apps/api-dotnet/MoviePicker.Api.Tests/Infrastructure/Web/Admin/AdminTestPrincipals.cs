using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.Cookies;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

internal static class AdminTestPrincipals
{
    public const string AdminId = "65f0c0ffee0000000000a001";
    public const string MemberId = "65f0c0ffee0000000000b002";

    public static readonly DateTimeOffset SignedInAt = new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);

    public static ClaimsPrincipal Session(string userId, string? method, string authenticationType = CookieAuthenticationDefaults.AuthenticationScheme, params Claim[] extra)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, userId),
            RecentAuthentication.ClaimFor(SignedInAt)
        };
        if (method is not null)
            claims.Add(SessionAuthMethod.ClaimFor(method));
        claims.AddRange(extra);
        return new ClaimsPrincipal(new ClaimsIdentity(claims, authenticationType));
    }

    public sealed class ListedAdmins(params string[] admins) : IAdminDirectory
    {
        public IReadOnlyCollection<string> AdminUserIds => admins;

        public bool IsAdmin(string? userId) => userId is not null && admins.Contains(userId);
    }
}
