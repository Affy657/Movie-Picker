using MoviePicker.Api.Application.DTOs;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed record AssistantAuthorizeQuery(
    string? ResponseType,
    string? ClientId,
    string? RedirectUri,
    string? CodeChallenge,
    string? CodeChallengeMethod,
    string? State,
    string? Scope,
    string? Resource);

public abstract record AssistantAuthorizeOutcome
{
    public sealed record ReturnToClient(string RedirectUrl) : AssistantAuthorizeOutcome;

    public sealed record AwaitingConsent(string RequestId, string BindingSecret, DateTimeOffset ExpiresAt) : AssistantAuthorizeOutcome;
}

public sealed record AssistantTokenRequest(
    string? GrantType,
    string? Code,
    string? RedirectUri,
    string? ClientId,
    string? CodeVerifier,
    string? RefreshToken,
    string? Scope,
    string? Resource);

public sealed record AssistantIssuedTokens(string AccessToken, int ExpiresIn, string RefreshToken, string Scope);

public sealed record AssistantTokenOutcome(AssistantIssuedTokens? Tokens, string? Error, string? ErrorDescription)
{
    public static AssistantTokenOutcome Issued(AssistantIssuedTokens tokens) => new(tokens, null, null);

    public static AssistantTokenOutcome Refused(string error, string description) => new(null, error, description);
}

public sealed record AssistantCaller(string UserId, string ConnectionId, IReadOnlyList<string> Scopes);

public interface IStartAssistantAuthorizationHandler
{
    Task<AssistantAuthorizeOutcome> HandleAsync(AssistantAuthorizeQuery query, CancellationToken ct = default);
}

public interface IGetAssistantAuthorizationHandler
{
    Task<AssistantAuthorizationResponse> HandleAsync(string requestId, CancellationToken ct = default);
}

public interface IDecideAssistantAuthorizationHandler
{
    Task<AssistantAuthorizationDecisionResponse> ApproveAsync(
        string userId, string requestId, string? bindingSecret, bool allowActions, CancellationToken ct = default);

    Task<AssistantAuthorizationDecisionResponse> DenyAsync(
        string requestId, string? bindingSecret, CancellationToken ct = default);
}

public interface IExchangeAssistantTokenHandler
{
    Task<AssistantTokenOutcome> HandleAsync(AssistantTokenRequest request, CancellationToken ct = default);
}

public interface IRevokeAssistantTokenHandler
{
    Task HandleAsync(string? token, string? clientId, CancellationToken ct = default);
}

public interface IAuthenticateAssistantHandler
{
    Task<AssistantCaller?> HandleAsync(string? accessToken, CancellationToken ct = default);
}

public interface IListAssistantConnectionsHandler
{
    Task<AssistantConnectionListResponse> HandleAsync(string userId, CancellationToken ct = default);
}

public interface IRevokeAssistantConnectionHandler
{
    Task HandleAsync(string userId, string connectionId, CancellationToken ct = default);
}
