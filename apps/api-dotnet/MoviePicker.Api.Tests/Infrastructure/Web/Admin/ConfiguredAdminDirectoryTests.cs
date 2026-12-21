using Microsoft.Extensions.Options;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Security;
using Xunit;
using static MoviePicker.Api.Tests.Infrastructure.Web.Admin.AdminTestPrincipals;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class ConfiguredAdminDirectoryTests
{
    private static ConfiguredAdminDirectory DirectoryOf(string? configured) =>
        new(Options.Create(new MoviePickerOptions { AdminUserIds = ConfiguredAdminDirectory.ParseIds(configured) }));

    [Fact]
    public void IsAdmin_AnAccountListedAmongOthers_IsTrue()
    {
        var directory = DirectoryOf($" {MemberId}x , {AdminId} ,,");

        Assert.True(directory.IsAdmin(AdminId));
        Assert.False(directory.IsAdmin(MemberId));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("  , ")]
    public void IsAdmin_WithoutAnyConfiguredAccount_IsNobody(string? configured)
    {
        var directory = DirectoryOf(configured);

        Assert.False(directory.IsAdmin(AdminId));
        Assert.False(directory.IsAdmin(string.Empty));
        Assert.False(directory.IsAdmin(null));
    }

    [Fact]
    public void IsAdmin_ComparesTheIdExactly()
    {
        var directory = DirectoryOf(AdminId);

        Assert.False(directory.IsAdmin(AdminId.ToUpperInvariant()));
    }
}
