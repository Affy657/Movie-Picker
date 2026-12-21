using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class AdminControllerConventionTests
{
    private static readonly HashSet<string> ReadMethods = new(StringComparer.Ordinal) { "GET", "HEAD" };

    [Route(ApiRoutePrefix.V1 + "/admin/stray")]
    private sealed class StrayAdminController : ControllerBase
    {
        [HttpGet]
        [AllowAnonymous]
        public OkResult Open() => Ok();

        [HttpPost]
        [Authorize(Policy = AuthPolicies.Admin)]
        public OkObjectResult WriteWithoutMarker([FromQuery] string target) => Ok(target);

        [HttpPost("fine")]
        [Authorize(Policy = AuthPolicies.Admin)]
        [AdminWrite]
        public OkObjectResult Write([FromBody] object request) => Ok(request);

        [HttpPost("search")]
        [Authorize(Policy = AuthPolicies.Admin)]
        [AdminReadThroughPost]
        public OkObjectResult Search([FromBody] object request) => Ok(request);
    }

    private static IEnumerable<string> Violations(Type controller)
    {
        var classAuthorize = controller.GetCustomAttributes<AuthorizeAttribute>(inherit: true);
        foreach (var action in controller.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly))
        {
            var verbs = action.GetCustomAttributes<HttpMethodAttribute>().SelectMany(verb => verb.HttpMethods).ToList();
            if (verbs.Count == 0)
                continue;
            var policies = classAuthorize.Concat(action.GetCustomAttributes<AuthorizeAttribute>()).Select(data => data.Policy);
            if (!policies.Contains(AuthPolicies.Admin))
                yield return $"{action.Name}: not behind the {AuthPolicies.Admin} policy";
            if (action.GetCustomAttribute<AllowAnonymousAttribute>() is not null)
                yield return $"{action.Name}: allows anonymous callers";
            if (verbs.All(ReadMethods.Contains))
                continue;
            if (action.GetCustomAttribute<AdminWriteAttribute>() is null && action.GetCustomAttribute<AdminReadThroughPostAttribute>() is null)
                yield return $"{action.Name}: writes without [AdminWrite]";
            if (!action.GetParameters().Any(parameter => parameter.GetCustomAttribute<FromBodyAttribute>() is not null))
                yield return $"{action.Name}: writes without a JSON body";
        }
    }

    [Fact]
    public void EveryConsoleAction_IsAdminOnly_AndEveryWriteAsksForARecentSignInAndAJsonBody()
    {
        Assert.Empty(Violations(typeof(AdminController)));
    }

    [Fact]
    public void AStrayAction_IsReported()
    {
        Assert.Equal(
            [
                "Open: not behind the admin policy",
                "Open: allows anonymous callers",
                "WriteWithoutMarker: writes without [AdminWrite]",
                "WriteWithoutMarker: writes without a JSON body"
            ],
            Violations(typeof(StrayAdminController)));
    }
}
