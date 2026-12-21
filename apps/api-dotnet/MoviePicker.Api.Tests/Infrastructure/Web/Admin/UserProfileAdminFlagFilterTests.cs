using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;
using static MoviePicker.Api.Tests.Infrastructure.Web.Admin.AdminTestPrincipals;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class UserProfileAdminFlagFilterTests
{
    private static async Task<IActionResult> FilterAsync(IActionResult result)
    {
        var actionContext = new ActionContext(new DefaultHttpContext(), new RouteData(), new ActionDescriptor());
        var context = new ResultExecutingContext(actionContext, [], result, controller: null!);
        await new UserProfileAdminFlagFilter(new ListedAdmins(AdminId))
            .OnResultExecutionAsync(context, () => Task.FromResult<ResultExecutedContext>(null!));
        return context.Result;
    }

    [Theory]
    [InlineData(AdminId, true)]
    [InlineData(MemberId, false)]
    public async Task AProfileResponse_SaysWhetherItsAccountAdministersTheSite(string userId, bool expected)
    {
        var profile = new UserProfileResponse { UserId = userId };

        await FilterAsync(new OkObjectResult(profile));

        Assert.Equal(expected, profile.IsAdmin);
    }

    [Fact]
    public async Task AnyOtherResponse_IsLeftUntouched()
    {
        var result = new OkObjectResult(new { userId = AdminId });

        Assert.Same(result, await FilterAsync(result));
    }
}
