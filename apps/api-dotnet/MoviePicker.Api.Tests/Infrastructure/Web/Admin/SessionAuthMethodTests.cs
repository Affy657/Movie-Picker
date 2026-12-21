using MoviePicker.Api.Infrastructure.Web;
using Xunit;
using static MoviePicker.Api.Tests.Infrastructure.Web.Admin.AdminTestPrincipals;

namespace MoviePicker.Api.Tests.Infrastructure.Web.Admin;

public sealed class SessionAuthMethodTests
{
    [Fact]
    public void MethodOf_ASessionOpenedByPasskey_IsPasskey()
    {
        var session = Session(AdminId, "passkey");

        Assert.Equal("passkey", SessionAuthMethod.MethodOf(session));
        Assert.True(SessionAuthMethod.IsPasskey(session));
    }

    [Fact]
    public void MethodOf_ASessionOpenedByPassword_IsNotPasskey()
    {
        var session = Session(AdminId, "email");

        Assert.Equal("email", SessionAuthMethod.MethodOf(session));
        Assert.False(SessionAuthMethod.IsPasskey(session));
    }

    [Fact]
    public void MethodOf_ASessionOpenedBeforeTheClaimExisted_IsUnknownAndNotPasskey()
    {
        var session = Session(AdminId, method: null);

        Assert.Null(SessionAuthMethod.MethodOf(session));
        Assert.False(SessionAuthMethod.IsPasskey(session));
    }
}
