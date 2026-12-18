using Microsoft.AspNetCore.Authorization;

namespace MoviePicker.Api.Infrastructure.Web;

public static class AuthPolicies
{
    public const string MemberOrGuest = "member-or-guest";
    public const string Assistant = "assistant";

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
    }
}
