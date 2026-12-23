using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;

namespace MoviePicker.Api.Application.UseCases.Auth;

public readonly record struct RevokedAccess(long Sessions, long AssistantConnections, long PushSubscriptions);

public sealed class AccountAccessRevocation
{
    private readonly IAuthSessionInvalidator _sessions;
    private readonly IAssistantConnectionRepository _assistantConnections;
    private readonly IAssistantAuthorizationRepository _assistantAuthorizations;
    private readonly IPushSubscriptionRepository _pushSubscriptions;
    private readonly ILogger<AccountAccessRevocation> _logger;

    public AccountAccessRevocation(
        IAuthSessionInvalidator sessions,
        IAssistantConnectionRepository assistantConnections,
        IAssistantAuthorizationRepository assistantAuthorizations,
        IPushSubscriptionRepository pushSubscriptions,
        ILogger<AccountAccessRevocation> logger)
    {
        _sessions = sessions;
        _assistantConnections = assistantConnections;
        _assistantAuthorizations = assistantAuthorizations;
        _pushSubscriptions = pushSubscriptions;
        _logger = logger;
    }

    public async Task<RevokedAccess> RevokeEverythingAsync(string userId, CancellationToken ct)
    {
        var sessions = await _sessions.InvalidateAllForUserAsync(userId, ct);
        await _assistantAuthorizations.DeleteByUserIdAsync(userId, ct);
        var assistantConnections = await _assistantConnections.DeleteByUserIdAsync(userId, ct);
        return new RevokedAccess(sessions, assistantConnections, await RevokePushSubscriptionsAsync(userId, ct));
    }

    private async Task<long> RevokePushSubscriptionsAsync(string userId, CancellationToken ct)
    {
        try
        {
            return await _pushSubscriptions.DeleteByUserIdAsync(userId, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "Push subscriptions not revoked for {UserId}", LogText.SingleLine(userId));
            return 0;
        }
    }
}
