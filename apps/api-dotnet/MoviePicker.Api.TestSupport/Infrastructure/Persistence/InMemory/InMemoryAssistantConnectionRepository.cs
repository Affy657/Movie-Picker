using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAssistantConnectionRepository : IAssistantConnectionRepository
{
    private readonly ConcurrentDictionary<string, AssistantConnection> _connections = new();
    private readonly ConcurrentDictionary<string, AssistantToken> _tokens = new();
    private readonly Lock _gate = new();

    public Task<AssistantConnection> AddConnectionAsync(AssistantConnection connection, CancellationToken ct = default)
    {
        var created = connection with { Id = Guid.NewGuid().ToString("N") };
        _connections[created.Id] = created;
        return Task.FromResult(created);
    }

    public Task<AssistantConnection?> GetConnectionAsync(string connectionId, CancellationToken ct = default) =>
        Task.FromResult(_connections.GetValueOrDefault(connectionId));

    public Task<IReadOnlyList<AssistantConnection>> ListConnectionsAsync(string userId, DateTimeOffset now, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<AssistantConnection>>(
            _connections.Values.Where(c => c.UserId == userId && c.ExpiresAt > now).ToList());

    public Task TouchConnectionAsync(string connectionId, DateTimeOffset lastUsedAt, DateTimeOffset expiresAt, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_connections.TryGetValue(connectionId, out var current))
                _connections[connectionId] = current with { LastUsedAt = lastUsedAt, ExpiresAt = expiresAt };
        }
        return Task.CompletedTask;
    }

    public Task<bool> DeleteConnectionAsync(string userId, string connectionId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (!_connections.TryGetValue(connectionId, out var current) || current.UserId != userId)
                return Task.FromResult(false);
            _connections.TryRemove(connectionId, out _);
            foreach (var token in _tokens.Values.Where(t => t.ConnectionId == connectionId))
                _tokens.TryRemove(token.Id, out _);
            return Task.FromResult(true);
        }
    }

    public Task AddTokenAsync(AssistantToken token, CancellationToken ct = default)
    {
        var created = token with { Id = Guid.NewGuid().ToString("N") };
        _tokens[created.Id] = created;
        return Task.CompletedTask;
    }

    public Task<AssistantToken?> FindActiveAccessTokenAsync(string tokenHash, DateTimeOffset now, CancellationToken ct = default) =>
        Task.FromResult(_tokens.Values.FirstOrDefault(t =>
            t.TokenHash == tokenHash && t.Kind == AssistantTokenKind.Access && t.ExpiresAt > now));

    public Task<AssistantToken?> FindTokenAsync(string tokenHash, CancellationToken ct = default) =>
        Task.FromResult(_tokens.Values.FirstOrDefault(t => t.TokenHash == tokenHash));

    public Task<AssistantRefreshRedemption?> RedeemRefreshTokenAsync(string tokenHash, DateTimeOffset now, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var match = _tokens.Values.FirstOrDefault(t =>
                t.TokenHash == tokenHash && t.Kind == AssistantTokenKind.Refresh && t.ExpiresAt > now);
            if (match is null)
                return Task.FromResult<AssistantRefreshRedemption?>(null);
            if (match.ConsumedAt is not null)
                return Task.FromResult<AssistantRefreshRedemption?>(new AssistantRefreshRedemption(match, false));
            var consumed = match with { ConsumedAt = now };
            _tokens[match.Id] = consumed;
            return Task.FromResult<AssistantRefreshRedemption?>(new AssistantRefreshRedemption(consumed, true));
        }
    }

    public Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        long removed = 0;
        foreach (var connection in _connections.Values.Where(c => c.UserId == userId))
        {
            if (_connections.TryRemove(connection.Id, out _))
                removed++;
        }
        foreach (var token in _tokens.Values.Where(t => t.UserId == userId))
            _tokens.TryRemove(token.Id, out _);
        return Task.FromResult(removed);
    }
}
