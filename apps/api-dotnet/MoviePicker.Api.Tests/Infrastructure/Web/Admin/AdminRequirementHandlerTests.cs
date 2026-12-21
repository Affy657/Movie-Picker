using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;
using static MoviePicker.Api.Tests.Infrastructure.Web.Admin.AdminTestPrincipals;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class AdminRequirementHandlerTests
{
    private static async Task<bool> GrantsAsync(ClaimsPrincipal user)
    {
        var requirement = new AdminRequirement();
        var context = new AuthorizationHandlerContext([requirement], user, null);
        await new AdminRequirementHandler(new ListedAdmins(AdminId)).HandleAsync(context);
        return context.HasSucceeded;
    }

    [Fact]
    public async Task AListedAccountOnASiteSession_IsGranted()
    {
        Assert.True(await GrantsAsync(Session(AdminId, "email")));
    }

    [Fact]
    public async Task AnAccountThatIsNotListed_IsRefused()
    {
        Assert.False(await GrantsAsync(Session(MemberId, "passkey")));
    }

    [Fact]
    public async Task AListedAccountBehindAnAssistantToken_IsRefused()
    {
        Assert.False(await GrantsAsync(Session(AdminId, "passkey", AssistantBearerHandler.SchemeName)));
    }

    [Fact]
    public async Task AGuestSession_IsRefused()
    {
        Assert.False(await GrantsAsync(Session(AdminId, null, extra: GuestPrincipal.Claim())));
    }

    [Fact]
    public async Task AnAnonymousVisitor_IsRefused()
    {
        Assert.False(await GrantsAsync(new ClaimsPrincipal(new ClaimsIdentity())));
    }
}
