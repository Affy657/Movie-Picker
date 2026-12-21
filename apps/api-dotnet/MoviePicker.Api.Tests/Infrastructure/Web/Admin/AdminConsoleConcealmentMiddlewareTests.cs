using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;
using static MoviePicker.Api.Tests.Infrastructure.Web.Admin.AdminTestPrincipals;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class AdminConsoleConcealmentMiddlewareTests
{
    private const string UsagePath = "/api/v1/admin/usage";

    private static readonly Endpoint ConsoleEndpoint = new(
        _ => Task.CompletedTask,
        new EndpointMetadataCollection(new AuthorizeAttribute { Policy = AuthPolicies.Admin }),
        "AdminController.Usage");

    private static async Task<(int Status, bool ReachedTheNextStep)> SendAsync(ClaimsPrincipal user, string path, Endpoint? endpoint)
    {
        var context = new DefaultHttpContext { User = user };
        context.Request.Path = path;
        context.Response.Body = new MemoryStream();
        context.SetEndpoint(endpoint);
        var reached = false;
        var middleware = new AdminConsoleConcealmentMiddleware(
            _ =>
            {
                reached = true;
                return Task.CompletedTask;
            },
            new ListedAdmins(AdminId));

        await middleware.InvokeAsync(context);

        return (context.Response.StatusCode, reached);
    }

    public static TheoryData<string> NotAnAdministrator => ["anonymous", "member", "admin-through-an-assistant"];

    private static ClaimsPrincipal PrincipalOf(string who) => who switch
    {
        "member" => Session(MemberId, "passkey"),
        "admin-through-an-assistant" => Session(AdminId, "passkey", AssistantBearerHandler.SchemeName),
        _ => new ClaimsPrincipal(new ClaimsIdentity())
    };

    [Theory]
    [MemberData(nameof(NotAnAdministrator))]
    public async Task ARouteTheConsoleServes_IsAnsweredNotFoundBeforeAnyLaterStep_ForAnyoneButAnAdministrator(string who)
    {
        var (status, reached) = await SendAsync(PrincipalOf(who), UsagePath, ConsoleEndpoint);

        Assert.Equal(StatusCodes.Status404NotFound, status);
        Assert.False(reached);
    }

    [Fact]
    public async Task AnAdministratorSiteSession_GoesOnToTheLaterSteps()
    {
        var (_, reached) = await SendAsync(Session(AdminId, "email"), UsagePath, ConsoleEndpoint);

        Assert.True(reached);
    }

    [Fact]
    public async Task APathOutsideTheConsole_IsLeftAlone()
    {
        var (_, reached) = await SendAsync(new ClaimsPrincipal(new ClaimsIdentity()), "/api/v1/administrators", null);

        Assert.True(reached);
    }
}
