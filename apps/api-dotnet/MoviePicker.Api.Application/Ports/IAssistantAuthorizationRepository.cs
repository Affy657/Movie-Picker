using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public sealed record AssistantCodeRedemption(AssistantAuthorizationRequest Request, bool FirstRedemption);

public interface IAssistantAuthorizationRepository
{
    Task<AssistantAuthorizationRequest> AddAsync(AssistantAuthorizationRequest request, CancellationToken ct = default);
    Task<AssistantAuthorizationRequest?> GetAsync(string id, CancellationToken ct = default);
    Task<bool> DecideAsync(AssistantAuthorizationRequest decided, CancellationToken ct = default);
    Task<AssistantCodeRedemption?> RedeemCodeAsync(string codeHash, DateTimeOffset now, CancellationToken ct = default);
    Task AttachConnectionAsync(string id, string connectionId, CancellationToken ct = default);
    Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default);
}
