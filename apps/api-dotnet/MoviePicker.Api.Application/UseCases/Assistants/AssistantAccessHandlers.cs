using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed class AuthenticateAssistantHandler(
    IAssistantConnectionRepository connections,
    TimeProvider clock) : IAuthenticateAssistantHandler
{
    public async Task<AssistantCaller?> HandleAsync(string? accessToken, CancellationToken ct = default)
    {
        if (accessToken is null || !accessToken.StartsWith(AssistantSecrets.AccessTokenPrefix, StringComparison.Ordinal))
            return null;
        var token = await connections.FindActiveAccessTokenAsync(AssistantSecrets.Hash(accessToken), clock.GetUtcNow(), ct);
        return token is null ? null : new AssistantCaller(token.UserId, token.ConnectionId, token.Scopes);
    }
}

public sealed class RevokeAssistantTokenHandler(IAssistantConnectionRepository connections) : IRevokeAssistantTokenHandler
{
    public async Task HandleAsync(string? token, string? clientId, CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(token))
            return;
        var stored = await connections.FindTokenAsync(AssistantSecrets.Hash(token), ct);
        if (stored is null)
            return;
        var connection = await connections.GetConnectionAsync(stored.ConnectionId, ct);
        if (connection is not null && string.Equals(connection.ClientId, clientId, StringComparison.Ordinal))
            await connections.DeleteConnectionAsync(connection.UserId, connection.Id, ct);
    }
}

public sealed class ListAssistantConnectionsHandler(
    IAssistantConnectionRepository connections,
    TimeProvider clock) : IListAssistantConnectionsHandler
{
    public async Task<AssistantConnectionListResponse> HandleAsync(string userId, CancellationToken ct = default)
    {
        var active = await connections.ListConnectionsAsync(userId, clock.GetUtcNow(), ct);
        return new AssistantConnectionListResponse
        {
            Items = active
                .OrderByDescending(connection => connection.LastUsedAt)
                .Select(connection => new AssistantConnectionResponse
                {
                    Id = connection.Id,
                    ClientName = connection.ClientName,
                    CanAct = AssistantScopes.AllowsActions(connection.Scopes),
                    ConnectedAt = connection.CreatedAt,
                    LastUsedAt = connection.LastUsedAt
                })
                .ToList()
        };
    }
}

public sealed class RevokeAssistantConnectionHandler(IAssistantConnectionRepository connections) : IRevokeAssistantConnectionHandler
{
    public async Task HandleAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        if (!await connections.DeleteConnectionAsync(userId, connectionId, ct))
            throw Errors.AssistantConnectionNotFound();
    }
}
