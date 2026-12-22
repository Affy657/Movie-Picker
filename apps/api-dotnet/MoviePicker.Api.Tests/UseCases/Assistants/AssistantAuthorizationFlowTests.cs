using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Assistants;

public sealed class AssistantAuthorizationFlowTests
{
    private const string ClientId = "https://claude.ai/oauth/mcp-oauth-client-metadata";
    private const string CallbackUri = "https://claude.ai/api/mcp/auth_callback";
    private const string Verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    private const string Challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
    private const string UserId = "user-1";
    private const string ApiBase = "https://api.movie-picker.fr";

    private sealed class Clock(DateTimeOffset now) : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = now;

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class Registry : IAssistantClientRegistry
    {
        public Task<AssistantClient?> ResolveAsync(string clientId, CancellationToken ct = default) =>
            Task.FromResult(clientId == ClientId
                ? new AssistantClient(ClientId, "Claude", [CallbackUri, "http://localhost/callback"])
                : null);
    }

    private readonly Clock _clock = new(new DateTimeOffset(2026, 12, 18, 12, 0, 0, TimeSpan.Zero));
    private readonly InMemoryAssistantAuthorizationRepository _requests = new();
    private readonly InMemoryAssistantConnectionRepository _connections = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly AssistantEndpoints _endpoints = new(ApiBase);

    private StartAssistantAuthorizationHandler Start() => new(new Registry(), _requests, _endpoints, _clock);

    private DecideAssistantAuthorizationHandler Decide() => new(_requests, _users, _endpoints, _clock);

    private ExchangeAssistantTokenHandler Exchange() => new(_requests, _connections, _users, _endpoints, _clock);

    private static AssistantAuthorizeQuery Query(
        string? redirectUri = CallbackUri, string? scope = null, string? method = Pkce.S256, string? resource = ApiBase + "/mcp") =>
        new("code", ClientId, redirectUri, Challenge, method, "xyz", scope, resource);

    private async Task<AssistantAuthorizeOutcome.AwaitingConsent> StartAsync(AssistantAuthorizeQuery? query = null) =>
        Assert.IsType<AssistantAuthorizeOutcome.AwaitingConsent>(await Start().HandleAsync(query ?? Query()));

    private static string QueryValue(string url, string key)
    {
        var query = new Uri(url).Query.TrimStart('?').Split('&');
        var pair = Assert.Single(query, p => p.StartsWith(key + "=", StringComparison.Ordinal));
        return Uri.UnescapeDataString(pair[(key.Length + 1)..]);
    }

    private async Task<string> ApprovedCodeAsync(bool allowActions = true, AssistantAuthorizeQuery? query = null)
    {
        await _users.AddAsync(new User { Id = UserId, Email = "a@example.com", Handle = "ad" });
        var pending = await StartAsync(query);
        var decision = await Decide().ApproveAsync(UserId, pending.RequestId, pending.BindingSecret, allowActions);
        return QueryValue(decision.RedirectUrl, "code");
    }

    private Task<AssistantTokenOutcome> RedeemAsync(string code, string? verifier = Verifier, string redirectUri = CallbackUri) =>
        Exchange().HandleAsync(new AssistantTokenRequest("authorization_code", code, redirectUri, ClientId, verifier, null, null, ApiBase + "/mcp"));

    private Task<AssistantTokenOutcome> RefreshAsync(string refreshToken, string? scope = null) =>
        Exchange().HandleAsync(new AssistantTokenRequest("refresh_token", null, null, ClientId, null, refreshToken, scope, null));

    [Fact]
    public async Task Start_RefusesAnUnknownClientWithoutRedirecting()
    {
        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            Start().HandleAsync(Query() with { ClientId = "https://evil.example/client.json" }));

        Assert.Equal(ErrorCodes.AssistantClientNotAllowed, ex.Reason);
    }

    [Fact]
    public async Task Start_RefusesARedirectTheClientDidNotRegister()
    {
        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            Start().HandleAsync(Query(redirectUri: "https://evil.example/callback")));

        Assert.Equal(ErrorCodes.AssistantClientNotAllowed, ex.Reason);
    }

    [Theory]
    [InlineData("plain", null, "invalid_request")]
    [InlineData(Pkce.S256, "https://elsewhere.example/mcp", "invalid_target")]
    public async Task Start_SendsOtherProblemsBackToTheClient(string method, string? resource, string error)
    {
        var outcome = await Start().HandleAsync(Query(method: method, resource: resource ?? ApiBase + "/mcp"));

        var back = Assert.IsType<AssistantAuthorizeOutcome.ReturnToClient>(outcome);
        Assert.Equal(error, QueryValue(back.RedirectUrl, "error"));
        Assert.Equal("xyz", QueryValue(back.RedirectUrl, "state"));
        Assert.Equal(ApiBase, QueryValue(back.RedirectUrl, "iss"));
    }

    [Fact]
    public async Task Get_DescribesTheRequestForTheConsentScreen()
    {
        var pending = await StartAsync(Query(redirectUri: "http://localhost:53682/callback", scope: "read"));

        var view = await new GetAssistantAuthorizationHandler(_requests, _clock).HandleAsync(pending.RequestId);

        Assert.Equal("Claude", view.ClientName);
        Assert.Equal("localhost", view.ReturnHost);
        Assert.True(view.ReturnsToThisDevice);
        Assert.False(view.RequestsActions);
    }

    [Fact]
    public async Task Get_ReportsAnExpiredRequest()
    {
        var pending = await StartAsync();
        _clock.Now += AssistantEndpoints.RequestLifetime;

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            new GetAssistantAuthorizationHandler(_requests, _clock).HandleAsync(pending.RequestId));

        Assert.Equal(ErrorCodes.AssistantAuthorizationExpired, ex.Reason);
    }

    [Fact]
    public async Task Approve_RefusesABrowserThatDidNotStartTheRequest()
    {
        await _users.AddAsync(new User { Id = UserId, Email = "a@example.com", Handle = "ad" });
        var pending = await StartAsync();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            Decide().ApproveAsync(UserId, pending.RequestId, "someone-else", allowActions: true));

        Assert.Equal(ErrorCodes.AssistantAuthorizationOtherBrowser, ex.Reason);
    }

    [Fact]
    public async Task Approve_IsSingleUse()
    {
        await _users.AddAsync(new User { Id = UserId, Email = "a@example.com", Handle = "ad" });
        var pending = await StartAsync();
        await Decide().ApproveAsync(UserId, pending.RequestId, pending.BindingSecret, allowActions: true);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            Decide().ApproveAsync(UserId, pending.RequestId, pending.BindingSecret, allowActions: true));

        Assert.Equal(ErrorCodes.AssistantAuthorizationExpired, ex.Reason);
    }

    [Fact]
    public async Task Deny_SendsAccessDeniedBackWithTheState()
    {
        var pending = await StartAsync();

        var decision = await Decide().DenyAsync(pending.RequestId, pending.BindingSecret);

        Assert.StartsWith(CallbackUri + "?", decision.RedirectUrl, StringComparison.Ordinal);
        Assert.Equal("access_denied", QueryValue(decision.RedirectUrl, "error"));
        Assert.Equal("xyz", QueryValue(decision.RedirectUrl, "state"));
    }

    [Fact]
    public async Task Redeem_IssuesTokensThatAuthenticateTheUserWithTheChosenScopes()
    {
        var code = await ApprovedCodeAsync(allowActions: false);

        var outcome = await RedeemAsync(code);

        var tokens = Assert.IsType<AssistantIssuedTokens>(outcome.Tokens);
        Assert.Equal("read", tokens.Scope);
        Assert.Equal(3600, tokens.ExpiresIn);
        Assert.StartsWith(AssistantSecrets.AccessTokenPrefix, tokens.AccessToken, StringComparison.Ordinal);
        var caller = await new AuthenticateAssistantHandler(_connections, _clock).HandleAsync(tokens.AccessToken);
        Assert.NotNull(caller);
        Assert.Equal(UserId, caller.UserId);
        Assert.Equal([AssistantScopes.Read], caller.Scopes);
    }

    [Fact]
    public async Task Redeem_RefusesAWrongVerifier()
    {
        var code = await ApprovedCodeAsync();

        var outcome = await RedeemAsync(code, verifier: Verifier[..^1] + "K");

        Assert.Equal("invalid_grant", outcome.Error);
    }

    [Fact]
    public async Task Redeem_RefusesAnExpiredCode()
    {
        var code = await ApprovedCodeAsync();
        _clock.Now += AssistantEndpoints.CodeLifetime;

        Assert.Equal("invalid_grant", (await RedeemAsync(code)).Error);
    }

    [Fact]
    public async Task Redeem_TwiceRevokesWhatTheFirstRedemptionIssued()
    {
        var code = await ApprovedCodeAsync();
        var first = await RedeemAsync(code);

        var second = await RedeemAsync(code);

        Assert.Equal("invalid_grant", second.Error);
        Assert.Null(await new AuthenticateAssistantHandler(_connections, _clock).HandleAsync(first.Tokens!.AccessToken));
    }

    [Fact]
    public async Task Refresh_RotatesTheRefreshTokenAndExtendsTheConnection()
    {
        var tokens = (await RedeemAsync(await ApprovedCodeAsync())).Tokens!;
        _clock.Now += TimeSpan.FromDays(20);

        var refreshed = await RefreshAsync(tokens.RefreshToken);

        Assert.NotNull(refreshed.Tokens);
        Assert.NotEqual(tokens.RefreshToken, refreshed.Tokens.RefreshToken);
        var connection = Assert.Single(await _connections.ListConnectionsAsync(UserId, _clock.Now));
        Assert.Equal(_clock.Now, connection.LastUsedAt);
        Assert.Equal(_clock.Now + AssistantEndpoints.ConnectionLifetime, connection.ExpiresAt);
    }

    [Fact]
    public async Task Refresh_ReplayingAnUsedTokenRevokesTheWholeConnection()
    {
        var tokens = (await RedeemAsync(await ApprovedCodeAsync())).Tokens!;
        var refreshed = (await RefreshAsync(tokens.RefreshToken)).Tokens!;

        var replay = await RefreshAsync(tokens.RefreshToken);

        Assert.Equal("invalid_grant", replay.Error);
        Assert.Equal("invalid_grant", (await RefreshAsync(refreshed.RefreshToken)).Error);
        Assert.Empty(await _connections.ListConnectionsAsync(UserId, _clock.Now));
    }

    [Fact]
    public async Task Redeem_RefusesTheCodeOfAnAccountSuspendedMeanwhile()
    {
        var code = await ApprovedCodeAsync();
        await SuspendAsync();

        Assert.Equal("invalid_grant", (await RedeemAsync(code)).Error);
        Assert.Empty(await _connections.ListConnectionsAsync(UserId, _clock.Now));
    }

    [Fact]
    public async Task Refresh_RefusesAnAccountSuspendedMeanwhile()
    {
        var tokens = (await RedeemAsync(await ApprovedCodeAsync())).Tokens!;
        await SuspendAsync();

        var refused = await RefreshAsync(tokens.RefreshToken);

        Assert.Equal("invalid_grant", refused.Error);
        Assert.Null(refused.Tokens);
    }

    private IUserRepository SuspendedOnceChecked()
    {
        var active = new User { Id = UserId, Email = "a@example.com", Handle = "ad" };
        var users = new Mock<IUserRepository>();
        users.SetupSequence(repository => repository.GetByIdAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(active)
            .ReturnsAsync(active with { Suspension = new AccountSuspension(_clock.Now, ModerationRule.SpamOrBot) });
        return users.Object;
    }

    [Fact]
    public async Task Redeem_AccountSuspendedWhileTheTokensWereIssued_KeepsNoConnection()
    {
        var code = await ApprovedCodeAsync();
        var exchange = new ExchangeAssistantTokenHandler(_requests, _connections, SuspendedOnceChecked(), _endpoints, _clock);

        var refused = await exchange.HandleAsync(new AssistantTokenRequest("authorization_code", code, CallbackUri, ClientId, Verifier, null, null, ApiBase + "/mcp"));

        Assert.Equal("invalid_grant", refused.Error);
        Assert.Null(refused.Tokens);
        Assert.Empty(await _connections.ListConnectionsAsync(UserId, _clock.Now));
    }

    [Fact]
    public async Task Refresh_AccountSuspendedWhileTheTokensWereIssued_LosesTheConnection()
    {
        var tokens = (await RedeemAsync(await ApprovedCodeAsync())).Tokens!;
        var exchange = new ExchangeAssistantTokenHandler(_requests, _connections, SuspendedOnceChecked(), _endpoints, _clock);

        var refused = await exchange.HandleAsync(new AssistantTokenRequest("refresh_token", null, null, ClientId, null, tokens.RefreshToken, null, null));

        Assert.Equal("invalid_grant", refused.Error);
        Assert.Empty(await _connections.ListConnectionsAsync(UserId, _clock.Now));
        Assert.Null(await new AuthenticateAssistantHandler(_connections, _clock).HandleAsync(tokens.AccessToken));
    }

    private async Task SuspendAsync()
    {
        var user = (await _users.GetByIdAsync(UserId))!;
        await _users.UpdateAsync(user with { Suspension = new AccountSuspension(_clock.Now, ModerationRule.SpamOrBot) });
    }

    [Fact]
    public async Task Refresh_CannotWidenTheGrantedScopes()
    {
        var tokens = (await RedeemAsync(await ApprovedCodeAsync(allowActions: false))).Tokens!;

        Assert.Equal("invalid_scope", (await RefreshAsync(tokens.RefreshToken, scope: "read write")).Error);
    }

    [Fact]
    public async Task ConnectionsList_ShowsWhatTheUserAllowedAndRevokeRemovesIt()
    {
        await RedeemAsync(await ApprovedCodeAsync(allowActions: true));

        var list = await new ListAssistantConnectionsHandler(_connections, _clock).HandleAsync(UserId);
        var item = Assert.Single(list.Items);
        Assert.Equal("Claude", item.ClientName);
        Assert.True(item.CanAct);

        await new RevokeAssistantConnectionHandler(_connections).HandleAsync(UserId, item.Id);
        Assert.Empty((await new ListAssistantConnectionsHandler(_connections, _clock).HandleAsync(UserId)).Items);
        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            new RevokeAssistantConnectionHandler(_connections).HandleAsync(UserId, item.Id));
        Assert.Equal(ErrorCodes.AssistantConnectionNotFound, ex.Reason);
    }

    [Fact]
    public async Task RevokeToken_DropsTheConnectionOfItsOwnClientOnly()
    {
        var tokens = (await RedeemAsync(await ApprovedCodeAsync())).Tokens!;

        await new RevokeAssistantTokenHandler(_connections).HandleAsync(tokens.RefreshToken, "https://claude.ai/other");
        Assert.Single(await _connections.ListConnectionsAsync(UserId, _clock.Now));

        await new RevokeAssistantTokenHandler(_connections).HandleAsync(tokens.RefreshToken, ClientId);
        Assert.Empty(await _connections.ListConnectionsAsync(UserId, _clock.Now));
    }

    [Fact]
    public async Task Authenticate_IgnoresTokensOfAnotherShape()
    {
        Assert.Null(await new AuthenticateAssistantHandler(_connections, _clock).HandleAsync("eyJhbGciOi.session"));
    }
}
