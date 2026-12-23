using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;

public interface ISecurityAlertMailer
{
    Task SendAsync(User user, SecurityAlert alert, Passkey? passkey = null, CancellationToken ct = default);

    Task SendAddressChangedAsync(User formerly, string newAddress, CancellationToken ct = default);
}
