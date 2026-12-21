using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;
using static MoviePicker.Api.Tests.Infrastructure.Web.Admin.AdminTestPrincipals;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class AdminConsoleGateFilterTests
{
    private const string PasskeyMethod = "passkey";
    private const string PasswordMethod = "email";

    private static readonly AuthorizeAttribute AdminPolicy = new() { Policy = AuthPolicies.Admin };

    private readonly RecordingDenials _denials = new();
    private readonly MovableTime _clock = new(SignedInAt.AddMinutes(1));

    private sealed class RecordingDenials : IRecordAdminConsoleDenialHandler
    {
        public List<(string UserId, string? Method)> Recorded { get; } = [];

        public List<string> SessionKeys { get; } = [];

        public Task HandleAsync(string adminUserId, string? sessionMethod, string sessionKey, CancellationToken ct = default)
        {
            Recorded.Add((adminUserId, sessionMethod));
            SessionKeys.Add(sessionKey);
            return Task.CompletedTask;
        }
    }

    private sealed class Environment(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "MoviePicker.Api";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class MovableTime(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private AdminConsoleGateFilter Filter(string environment = "Production") => new(_denials, _clock, new Environment(environment));

    private static ActionExecutingContext ContextFor(ClaimsPrincipal user, string? secFetchSite, params object[] metadata)
    {
        var http = new DefaultHttpContext { User = user };
        if (secFetchSite is not null)
            http.Request.Headers["Sec-Fetch-Site"] = secFetchSite;
        var actionContext = new ActionContext(http, new RouteData(), new ActionDescriptor { EndpointMetadata = metadata });
        return new ActionExecutingContext(actionContext, [], new Dictionary<string, object?>(), null!);
    }

    private static (ActionExecutionDelegate Next, Func<bool> WasCalled) TrackedNext()
    {
        var called = false;
        ActionExecutionDelegate next = () =>
        {
            called = true;
            return Task.FromResult<ActionExecutedContext>(null!);
        };
        return (next, () => called);
    }

    [Fact]
    public async Task AnEndpointOutsideTheConsole_IsLeftAlone()
    {
        var (next, wasCalled) = TrackedNext();

        await Filter().OnActionExecutionAsync(ContextFor(Session(MemberId, PasswordMethod), "cross-site"), next);

        Assert.True(wasCalled());
        Assert.Empty(_denials.Recorded);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("same-origin")]
    [InlineData("none")]
    public async Task APasskeySession_FromTheSiteItself_GoesThrough(string? secFetchSite)
    {
        var (next, wasCalled) = TrackedNext();

        await Filter().OnActionExecutionAsync(ContextFor(Session(AdminId, PasskeyMethod), secFetchSite, AdminPolicy), next);

        Assert.True(wasCalled());
    }

    [Fact]
    public async Task ARequestFromASiblingSubdomain_IsRefusedOutsideDevelopment()
    {
        var (next, wasCalled) = TrackedNext();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            Filter().OnActionExecutionAsync(ContextFor(Session(AdminId, PasskeyMethod), "same-site", AdminPolicy), next));

        Assert.Equal(ErrorCodes.Forbidden, ex.Reason);
        Assert.False(wasCalled());
    }

    [Fact]
    public async Task ARequestFromTheDevelopmentFront_OnAnotherPort_GoesThrough()
    {
        var (next, wasCalled) = TrackedNext();

        await Filter("Development").OnActionExecutionAsync(ContextFor(Session(AdminId, PasskeyMethod), "same-site", AdminPolicy), next);

        Assert.True(wasCalled());
    }

    [Fact]
    public async Task ARequestSentFromAnotherSite_IsRefusedBeforeAnythingIsRecorded()
    {
        var (next, wasCalled) = TrackedNext();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            Filter().OnActionExecutionAsync(ContextFor(Session(AdminId, PasswordMethod), "cross-site", AdminPolicy), next));

        Assert.Equal(ErrorCodes.Forbidden, ex.Reason);
        Assert.False(wasCalled());
        Assert.Empty(_denials.Recorded);
    }

    [Theory]
    [InlineData("email")]
    [InlineData("google")]
    [InlineData(null)]
    public async Task ASessionNotOpenedByPasskey_IsRefusedAndJournaled(string? method)
    {
        var (next, wasCalled) = TrackedNext();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            Filter().OnActionExecutionAsync(ContextFor(Session(AdminId, method), null, AdminPolicy), next));

        Assert.Equal(ErrorCodes.AdminPasskeyRequired, ex.Reason);
        Assert.Equal(method ?? "unknown", ex.Parameters!["method"]);
        Assert.False(wasCalled());
        Assert.Equal([(AdminId, method)], _denials.Recorded);
    }

    [Fact]
    public async Task ARefusal_IsKeyedOnTheSessionThatWasRefused()
    {
        var (next, _) = TrackedNext();

        await Assert.ThrowsAsync<ForbiddenException>(() =>
            Filter().OnActionExecutionAsync(ContextFor(Session(AdminId, PasswordMethod), null, AdminPolicy), next));

        Assert.Equal([$"{AdminId}|email|{SignedInAt.ToUnixTimeSeconds()}"], _denials.SessionKeys);
    }

    [Fact]
    public async Task AWrite_WithARecentPasskeySignIn_GoesThrough()
    {
        var (next, wasCalled) = TrackedNext();

        await Filter().OnActionExecutionAsync(
            ContextFor(Session(AdminId, PasskeyMethod), "same-origin", AdminPolicy, new AdminWriteAttribute()), next);

        Assert.True(wasCalled());
    }

    [Fact]
    public async Task AWrite_WithAnOlderPasskeySignIn_AsksForANewSignIn()
    {
        _clock.Now = SignedInAt.Add(RecentAuthentication.Window).AddSeconds(1);
        var (next, wasCalled) = TrackedNext();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            Filter().OnActionExecutionAsync(
                ContextFor(Session(AdminId, PasskeyMethod), "same-origin", AdminPolicy, new AdminWriteAttribute()), next));

        Assert.Equal(ErrorCodes.ReauthenticationRequired, ex.Reason);
        Assert.False(wasCalled());
        Assert.Empty(_denials.Recorded);
    }

    [Fact]
    public async Task ARead_WithAnOlderPasskeySignIn_GoesThrough()
    {
        _clock.Now = SignedInAt.AddHours(5);
        var (next, wasCalled) = TrackedNext();

        await Filter().OnActionExecutionAsync(ContextFor(Session(AdminId, PasskeyMethod), null, AdminPolicy), next);

        Assert.True(wasCalled());
    }
}
