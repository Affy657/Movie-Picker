using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed class ExchangeAssistantTokenHandler(
    IAssistantAuthorizationRepository requests,
    IAssistantConnectionRepository connections,
    IUserRepository users,
    AssistantEndpoints endpoints,
    TimeProvider clock) : IExchangeAssistantTokenHandler
{
    private const string InvalidRequest = "invalid_request";
    private const string InvalidGrant = "invalid_grant";
    private const string ConnectionNoLongerActive = "The connection is no longer active.";

    public Task<AssistantTokenOutcome> HandleAsync(AssistantTokenRequest request, CancellationToken ct = default) =>
        request.GrantType switch
        {
            "authorization_code" => RedeemCodeAsync(request, ct),
            "refresh_token" => RefreshAsync(request, ct),
            _ => Task.FromResult(AssistantTokenOutcome.Refused("unsupported_grant_type", "Use authorization_code or refresh_token."))
        };

    private async Task<AssistantTokenOutcome> RedeemCodeAsync(AssistantTokenRequest request, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(request.Code) || string.IsNullOrEmpty(request.CodeVerifier))
            return AssistantTokenOutcome.Refused(InvalidRequest, "code and code_verifier are required.");
        if (!endpoints.NamesThisResource(request.Resource))
            return AssistantTokenOutcome.Refused("invalid_target", "Unknown resource.");

        var now = clock.GetUtcNow();
        var redemption = await requests.RedeemCodeAsync(AssistantSecrets.Hash(request.Code), now, ct);
        if (redemption is null)
            return AssistantTokenOutcome.Refused(InvalidGrant, "Unknown authorization code.");
        var authorization = redemption.Request;
        if (!redemption.FirstRedemption)
        {
            if (authorization is { UserId: { } owner, ConnectionId: { } issued })
                await connections.DeleteConnectionAsync(owner, issued, ct);
            return AssistantTokenOutcome.Refused(InvalidGrant, "Authorization code already used.");
        }

        if (authorization.UserId is null
            || authorization.CodeExpiresAt is not { } expiresAt
            || expiresAt <= now
            || !string.Equals(authorization.ClientId, request.ClientId, StringComparison.Ordinal)
            || !string.Equals(authorization.RedirectUri, request.RedirectUri, StringComparison.Ordinal)
            || !Pkce.Verifies(request.CodeVerifier, authorization.CodeChallenge)
            || await users.GetByIdAsync(authorization.UserId, ct) is not { Suspension: null })
            return AssistantTokenOutcome.Refused(InvalidGrant, "Invalid authorization code.");

        var connection = await connections.AddConnectionAsync(new AssistantConnection
        {
            UserId = authorization.UserId,
            ClientId = authorization.ClientId,
            ClientName = authorization.ClientName,
            Scopes = authorization.GrantedScopes,
            CreatedAt = now,
            LastUsedAt = now,
            ExpiresAt = now + AssistantEndpoints.ConnectionLifetime
        }, ct);
        await requests.AttachConnectionAsync(authorization.Id, connection.Id, ct);
        return await IssueUnlessSuspendedMeanwhileAsync(connection, connection.Scopes, now, ct);
    }

    private async Task<AssistantTokenOutcome> RefreshAsync(AssistantTokenRequest request, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(request.RefreshToken))
            return AssistantTokenOutcome.Refused(InvalidRequest, "refresh_token is required.");

        var now = clock.GetUtcNow();
        var redemption = await connections.RedeemRefreshTokenAsync(AssistantSecrets.Hash(request.RefreshToken), now, ct);
        if (redemption is null)
            return AssistantTokenOutcome.Refused(InvalidGrant, "Unknown or expired refresh token.");
        var refresh = redemption.Token;
        if (!redemption.FirstRedemption)
        {
            await connections.DeleteConnectionAsync(refresh.UserId, refresh.ConnectionId, ct);
            return AssistantTokenOutcome.Refused(InvalidGrant, "Refresh token already used.");
        }

        var connection = await connections.GetConnectionAsync(refresh.ConnectionId, ct);
        if (connection is null
            || connection.ExpiresAt <= now
            || !string.Equals(connection.ClientId, request.ClientId, StringComparison.Ordinal)
            || await users.GetByIdAsync(connection.UserId, ct) is not { Suspension: null })
            return AssistantTokenOutcome.Refused(InvalidGrant, ConnectionNoLongerActive);

        var scopes = connection.Scopes;
        if (!string.IsNullOrWhiteSpace(request.Scope))
        {
            var asked = AssistantScopes.Requested(request.Scope);
            if (asked.Except(connection.Scopes, StringComparer.Ordinal).Any())
                return AssistantTokenOutcome.Refused("invalid_scope", "The connection does not allow these scopes.");
            scopes = asked;
        }

        await connections.TouchConnectionAsync(connection.Id, now, now + AssistantEndpoints.ConnectionLifetime, ct);
        return await IssueUnlessSuspendedMeanwhileAsync(connection, scopes, now, ct);
    }

    private async Task<AssistantTokenOutcome> IssueUnlessSuspendedMeanwhileAsync(
        AssistantConnection connection, IReadOnlyList<string> scopes, DateTimeOffset now, CancellationToken ct)
    {
        var issued = await IssueAsync(connection, scopes, now, ct);
        if (await users.GetByIdAsync(connection.UserId, ct) is { Suspension: null })
            return AssistantTokenOutcome.Issued(issued);
        await connections.DeleteConnectionAsync(connection.UserId, connection.Id, CancellationToken.None);
        return AssistantTokenOutcome.Refused(InvalidGrant, ConnectionNoLongerActive);
    }

    private async Task<AssistantIssuedTokens> IssueAsync(
        AssistantConnection connection, IReadOnlyList<string> scopes, DateTimeOffset now, CancellationToken ct)
    {
        var access = AssistantSecrets.Generate(AssistantSecrets.AccessTokenPrefix);
        var refresh = AssistantSecrets.Generate(AssistantSecrets.RefreshTokenPrefix);
        await connections.AddTokenAsync(Token(connection, AssistantTokenKind.Access, access.Hash, scopes, now, now + AssistantEndpoints.AccessTokenLifetime), ct);
        await connections.AddTokenAsync(Token(connection, AssistantTokenKind.Refresh, refresh.Hash, scopes, now, now + AssistantEndpoints.ConnectionLifetime), ct);
        return new AssistantIssuedTokens(
            access.Plain,
            (int)AssistantEndpoints.AccessTokenLifetime.TotalSeconds,
            refresh.Plain,
            AssistantScopes.Format(scopes));
    }

    private static AssistantToken Token(
        AssistantConnection connection, AssistantTokenKind kind, string hash, IReadOnlyList<string> scopes, DateTimeOffset now, DateTimeOffset expiresAt) =>
        new()
        {
            ConnectionId = connection.Id,
            UserId = connection.UserId,
            Kind = kind,
            TokenHash = hash,
            Scopes = scopes,
            CreatedAt = now,
            ExpiresAt = expiresAt
        };
}
