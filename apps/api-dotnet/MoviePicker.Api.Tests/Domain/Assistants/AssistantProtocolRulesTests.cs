using MoviePicker.Api.Domain.Assistants;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Assistants;

public sealed class AssistantProtocolRulesTests
{
    private const string Verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    private const string Challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

    [Fact]
    public void Pkce_AcceptsTheVerifierOfRfc7636AppendixB()
    {
        Assert.True(Pkce.IsWellFormedChallenge(Challenge));
        Assert.True(Pkce.Verifies(Verifier, Challenge));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("too-short")]
    [InlineData("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXK")]
    [InlineData("dBjftJeZ4CVP+mB92K27uhbUJU1p1r_wW1gFWFOEjXk")]
    public void Pkce_RefusesAnyOtherVerifier(string? verifier)
    {
        Assert.False(Pkce.Verifies(verifier, Challenge));
    }

    [Theory]
    [InlineData(null, false)]
    [InlineData("plain-text-challenge", false)]
    [InlineData("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-c=", false)]
    public void Pkce_OnlyTakesAnS256Challenge(string? challenge, bool expected)
    {
        Assert.Equal(expected, Pkce.IsWellFormedChallenge(challenge));
    }

    [Theory]
    [InlineData("https://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback")]
    [InlineData("https://claude.ai/api/mcp/auth_callback", "https://claude.ai/api/mcp/auth_callback/", null)]
    [InlineData("https://claude.ai/api/mcp/auth_callback", "https://evil.example/api/mcp/auth_callback", null)]
    [InlineData("http://localhost/callback", "http://localhost:53682/callback", "http://localhost:53682/callback")]
    [InlineData("http://127.0.0.1/callback?app=code", "http://127.0.0.1:9000/callback?app=code", "http://127.0.0.1:9000/callback?app=code")]
    [InlineData("http://localhost/callback", "http://localhost:9000/other", null)]
    [InlineData("http://localhost/callback", "http://127.0.0.1:9000/callback", null)]
    [InlineData("http://localhost/callback", "http://localhost:9000/callback#fragment", null)]
    [InlineData("https://claude.ai/callback", "https://claude.ai:8443/callback", null)]
    [InlineData("https://claude.ai/callback", "not a url", null)]
    public void RedirectUri_IsTheRegisteredOneWithOnlyTheLoopbackPortTakenFromTheRequest(string registered, string requested, string? expected)
    {
        Assert.Equal(expected, AssistantRedirectUri.Resolve(registered, requested));
    }

    [Fact]
    public void RedirectUri_AppendsEscapedParametersAndSkipsMissingOnes()
    {
        var url = AssistantRedirectUri.WithParameters("http://localhost:9000/callback?x=1",
            [new("code", "a b"), new("state", null), new("iss", "https://api.movie-picker.fr")]);

        Assert.Equal("http://localhost:9000/callback?x=1&code=a%20b&iss=https%3A%2F%2Fapi.movie-picker.fr", url);
    }

    [Theory]
    [InlineData("https://claude.ai/callback", "https://claude.ai/callback?state=%26code%3Dstolen%23%40evil.example")]
    [InlineData("https://claude.ai/callback?x=a?b", "https://claude.ai/callback?x=a?b&state=%26code%3Dstolen%23%40evil.example")]
    public void RedirectUri_KeepsTheStateOfTheCallerInsideItsOwnParameter(string redirectUri, string expected)
    {
        Assert.Equal(expected, AssistantRedirectUri.WithParameters(redirectUri, [new("state", "&code=stolen#@evil.example")]));
    }

    [Fact]
    public void RedirectUri_StaysAsRegisteredWithoutAnyParameter()
    {
        Assert.Equal("https://claude.ai/callback", AssistantRedirectUri.WithParameters("https://claude.ai/callback", [new("state", null)]));
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("", true)]
    [InlineData("read", false)]
    [InlineData("read write", true)]
    [InlineData("write offline_access", true)]
    [InlineData("offline_access", false)]
    public void Scopes_AlwaysIncludeReadingAndAskForActionsUnlessReadOnly(string? scope, bool asksForActions)
    {
        var requested = AssistantScopes.Requested(scope);

        Assert.Contains(AssistantScopes.Read, requested);
        Assert.Equal(asksForActions, AssistantScopes.AllowsActions(requested));
    }
}
