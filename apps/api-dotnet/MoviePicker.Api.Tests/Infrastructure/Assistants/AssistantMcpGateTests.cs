using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Infrastructure.Assistants.Mcp;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Assistants;

public sealed class AssistantMcpGateTests
{
    private const string VoteCall = """{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"vote_for_movie","arguments":{}}}""";

    private readonly Mock<IAuthenticationService> authentication = new();

    private DefaultHttpContext Request(string method, string body)
    {
        var services = new ServiceCollection().AddSingleton(authentication.Object).BuildServiceProvider();
        var context = new DefaultHttpContext { RequestServices = services };
        context.Request.Method = method;
        var bytes = Encoding.UTF8.GetBytes(body);
        context.Request.Body = new MemoryStream(bytes);
        context.Request.ContentLength = bytes.Length;
        return context;
    }

    private void AuthenticatesWith(params string[] scopes)
    {
        var claims = scopes.Select(scope => new Claim(AssistantBearerHandler.ScopeClaim, scope)).ToList();
        claims.Add(new Claim(ClaimTypes.NameIdentifier, "user-1"));
        var principal = new ClaimsPrincipal(new ClaimsIdentity(claims, AssistantBearerHandler.SchemeName));
        authentication
            .Setup(service => service.AuthenticateAsync(It.IsAny<HttpContext>(), AssistantBearerHandler.SchemeName))
            .ReturnsAsync(AuthenticateResult.Success(new AuthenticationTicket(principal, AssistantBearerHandler.SchemeName)));
    }

    [Theory]
    [InlineData(VoteCall, true)]
    [InlineData("""{"method":"tools/call","params":{"name":"search_movies"}}""", false)]
    [InlineData("""{"method":"tools/list","params":{"name":"vote_for_movie"}}""", false)]
    [InlineData("""{"method":"tools/call","params":{"name":42}}""", false)]
    [InlineData("""{"method":"tools/call","params":"vote_for_movie"}""", false)]
    [InlineData("""{"method":"tools/call"}""", false)]
    [InlineData("""{"method":7}""", false)]
    [InlineData("""[{"method":"tools/call","params":{"name":"vote_for_movie"}}]""", false)]
    [InlineData("not json", false)]
    public async Task CallsAnActionTool_ReadsOnlyAToolCallThatNamesAnAction(string body, bool expected)
    {
        var context = Request(HttpMethods.Post, body);

        Assert.Equal(expected, await AssistantMcpGate.CallsAnActionToolAsync(context.Request));
        Assert.Equal(0, context.Request.Body.Position);
    }

    [Fact]
    public async Task CallsAnActionTool_IgnoresAnythingButAPost()
    {
        Assert.False(await AssistantMcpGate.CallsAnActionToolAsync(Request(HttpMethods.Get, VoteCall).Request));
    }

    [Fact]
    public async Task CallsAnActionTool_DoesNotReadAnOversizedBody()
    {
        var context = Request(HttpMethods.Post, VoteCall);
        context.Request.ContentLength = 1024 * 1024;

        Assert.False(await AssistantMcpGate.CallsAnActionToolAsync(context.Request));
    }

    [Fact]
    public async Task Gate_ForbidsAnActionToAConnectionThatOnlyReads()
    {
        AuthenticatesWith(AssistantScopes.Read);
        var reached = false;
        var context = Request(HttpMethods.Post, VoteCall);

        await new AssistantMcpGate(_ => { reached = true; return Task.CompletedTask; }).InvokeAsync(context);

        Assert.False(reached);
        authentication.Verify(service => service.ForbidAsync(context, AssistantBearerHandler.SchemeName, null), Times.Once);
    }

    [Fact]
    public async Task Gate_LetsAnActionThroughForAConnectionAllowedToAct()
    {
        AuthenticatesWith(AssistantScopes.Read, AssistantScopes.Write);
        HttpContext? reached = null;
        var context = Request(HttpMethods.Post, VoteCall);

        await new AssistantMcpGate(next => { reached = next; return Task.CompletedTask; }).InvokeAsync(context);

        Assert.Same(context, reached);
        Assert.True(AssistantBearerHandler.Allows(context.User, AssistantScopes.Write));
    }

    [Fact]
    public async Task Gate_PassesAnUnauthenticatedCallOnWithAnEmptyUser()
    {
        authentication
            .Setup(service => service.AuthenticateAsync(It.IsAny<HttpContext>(), AssistantBearerHandler.SchemeName))
            .ReturnsAsync(AuthenticateResult.NoResult());
        var reached = false;
        var context = Request(HttpMethods.Post, VoteCall);

        await new AssistantMcpGate(_ => { reached = true; return Task.CompletedTask; }).InvokeAsync(context);

        Assert.True(reached);
        Assert.False(context.User.Identity?.IsAuthenticated);
    }
}
