using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Tests.Builders;

public sealed record SentSecurityAlert(string UserId, SecurityAlert Alert, string? PasskeyId);

public sealed class RecordingSecurityAlerts : ISecurityAlertMailer
{
    public List<SentSecurityAlert> Sent { get; } = [];

    public Task SendAsync(User user, SecurityAlert alert, Passkey? passkey = null, CancellationToken ct = default)
    {
        Sent.Add(new SentSecurityAlert(user.Id, alert, passkey?.Id));
        return Task.CompletedTask;
    }

    public List<(string FormerAddress, string NewAddress)> AddressChanges { get; } = [];

    public Task SendAddressChangedAsync(User formerly, string newAddress, CancellationToken ct = default)
    {
        AddressChanges.Add((formerly.Email, newAddress));
        return Task.CompletedTask;
    }
}
