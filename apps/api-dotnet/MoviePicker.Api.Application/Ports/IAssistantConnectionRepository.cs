using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public sealed record AssistantRefreshRedemption(AssistantToken Token, bool FirstRedemption);

public interface IAssistantConnectionRepository
{
    Task<AssistantConnection> AddConnectionAsync(AssistantConnection connection, CancellationToken ct = default);
    Task<AssistantConnection?> GetConnectionAsync(string connectionId, CancellationToken ct = default);
    Task<IReadOnlyList<AssistantConnection>> ListConnectionsAsync(string userId, DateTimeOffset now, CancellationToken ct = default);
    Task TouchConnectionAsync(string connectionId, DateTimeOffset lastUsedAt, DateTimeOffset expiresAt, CancellationToken ct = default);
    Task<bool> DeleteConnectionAsync(string userId, string connectionId, CancellationToken ct = default);
    Task AddTokenAsync(AssistantToken token, CancellationToken ct = default);
    Task<AssistantToken?> FindActiveAccessTokenAsync(string tokenHash, DateTimeOffset now, CancellationToken ct = default);
    Task<AssistantToken?> FindTokenAsync(string tokenHash, CancellationToken ct = default);
    Task<AssistantRefreshRedemption?> RedeemRefreshTokenAsync(string tokenHash, DateTimeOffset now, CancellationToken ct = default);
    Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default);
}
