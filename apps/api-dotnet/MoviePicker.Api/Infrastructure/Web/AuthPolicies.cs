using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;

namespace MoviePicker.Api.Infrastructure.Web;

public static class AuthPolicies
{
    public const string MemberOrGuest = "member-or-guest";
    public const string Assistant = "assistant";
    public const string Admin = "admin";

    public static bool RequiresAdmin(IEnumerable<object> endpointMetadata) =>
        endpointMetadata.OfType<IAuthorizeData>().Any(data => data.Policy == Admin);

    public static void Configure(AuthorizationOptions options)
    {
        options.DefaultPolicy = new AuthorizationPolicyBuilder()
            .RequireAuthenticatedUser()
            .RequireAssertion(context => !GuestPrincipal.IsGuest(context.User))
            .Build();
        options.AddPolicy(MemberOrGuest, policy => policy.RequireAuthenticatedUser());
        options.AddPolicy(Assistant, policy => policy
            .AddAuthenticationSchemes(AssistantBearerHandler.SchemeName)
            .RequireAuthenticatedUser());
        options.AddPolicy(Admin, policy => policy
            .AddAuthenticationSchemes(CookieAuthenticationDefaults.AuthenticationScheme)
            .AddRequirements(new AdminRequirement()));
    }
}
