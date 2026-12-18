using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAssistantAuthorizationRepository : IAssistantAuthorizationRepository
{
    private readonly ConcurrentDictionary<string, AssistantAuthorizationRequest> _byId = new();
    private readonly Lock _gate = new();

    public Task<AssistantAuthorizationRequest> AddAsync(AssistantAuthorizationRequest request, CancellationToken ct = default)
    {
        var created = request with { Id = Guid.NewGuid().ToString("N") };
        _byId[created.Id] = created;
        return Task.FromResult(created);
    }

    public Task<AssistantAuthorizationRequest?> GetAsync(string id, CancellationToken ct = default) =>
        Task.FromResult(_byId.GetValueOrDefault(id));

    public Task<bool> DecideAsync(AssistantAuthorizationRequest decided, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (!_byId.TryGetValue(decided.Id, out var current) || current.DecidedAt is not null)
                return Task.FromResult(false);
            _byId[decided.Id] = decided;
            return Task.FromResult(true);
        }
    }

    public Task<AssistantCodeRedemption?> RedeemCodeAsync(string codeHash, DateTimeOffset now, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var match = _byId.Values.FirstOrDefault(r => r.CodeHash == codeHash);
            if (match is null)
                return Task.FromResult<AssistantCodeRedemption?>(null);
            if (match.CodeRedeemedAt is not null)
                return Task.FromResult<AssistantCodeRedemption?>(new AssistantCodeRedemption(match, false));
            var redeemed = match with { CodeRedeemedAt = now };
            _byId[match.Id] = redeemed;
            return Task.FromResult<AssistantCodeRedemption?>(new AssistantCodeRedemption(redeemed, true));
        }
    }

    public Task AttachConnectionAsync(string id, string connectionId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_byId.TryGetValue(id, out var current))
                _byId[id] = current with { ConnectionId = connectionId };
        }
        return Task.CompletedTask;
    }

    public Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        long removed = 0;
        foreach (var request in _byId.Values.Where(r => r.UserId == userId))
        {
            if (_byId.TryRemove(request.Id, out _))
                removed++;
        }
        return Task.FromResult(removed);
    }
}
