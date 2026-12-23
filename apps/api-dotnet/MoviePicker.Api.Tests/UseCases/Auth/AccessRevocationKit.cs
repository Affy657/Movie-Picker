using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth;

public sealed class AccessRevocationKit
{
    private static readonly DateTimeOffset ConnectedAt = new(2026, 12, 1, 10, 0, 0, TimeSpan.Zero);

    private readonly InMemoryAssistantConnectionRepository _connections = new();
    private readonly InMemoryAssistantAuthorizationRepository _authorizations = new();
    private string _authorizationId = string.Empty;

    public AccountAccessRevocation Service(
        IAuthSessionInvalidator? sessions = null,
        IPushSubscriptionRepository? pushSubscriptions = null) =>
        new(
            sessions ?? Mock.Of<IAuthSessionInvalidator>(),
            _connections,
            _authorizations,
            pushSubscriptions ?? Mock.Of<IPushSubscriptionRepository>(),
            NullLogger<AccountAccessRevocation>.Instance);

    public async Task ConnectAnAssistantAsync(string userId)
    {
        await _connections.AddConnectionAsync(new AssistantConnection
        {
            UserId = userId,
            ClientName = "Claude",
            CreatedAt = ConnectedAt,
            LastUsedAt = ConnectedAt,
            ExpiresAt = ConnectedAt.AddDays(30)
        });
        var authorization = await _authorizations.AddAsync(new AssistantAuthorizationRequest { UserId = userId, CodeHash = "pending-code" });
        _authorizationId = authorization.Id;
    }

    public async Task AssertNoAssistantIsLeftAsync(string userId)
    {
        Assert.Empty(await _connections.ListConnectionsAsync(userId, ConnectedAt));
        Assert.Null(await _authorizations.GetAsync(_authorizationId));
    }
}
