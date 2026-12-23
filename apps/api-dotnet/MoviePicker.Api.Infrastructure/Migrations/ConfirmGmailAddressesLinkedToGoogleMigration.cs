using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Migrations;

public sealed class ConfirmGmailAddressesLinkedToGoogleMigration : IDataMigration
{
    private const string GmailDomain = "@gmail.com";
    private const string GoogleProvider = "google";

    private readonly IUserRepository _users;

    public ConfirmGmailAddressesLinkedToGoogleMigration(IUserRepository users)
    {
        _users = users;
    }

    public string Id => "2026-12-22-001-confirm-gmail-addresses-linked-to-google";

    public async Task<long> ExecuteAsync(CancellationToken ct = default)
    {
        var confirmed = 0L;
        foreach (var user in await _users.ListUnconfirmedWithIdentityAsync(ct))
        {
            ct.ThrowIfCancellationRequested();
            var owned = user.Identities
                .Where(identity => IsTheGmailAddressOf(user, identity))
                .OrderBy(identity => identity.LinkedAt)
                .FirstOrDefault();
            if (owned is not null && await _users.MarkEmailVerifiedAsync(user.Id, owned.LinkedAt, ct))
                confirmed++;
        }

        return confirmed;
    }

    private static bool IsTheGmailAddressOf(User user, LinkedIdentity identity)
    {
        var address = user.Email.Trim();
        return identity.Provider == GoogleProvider
            && address.EndsWith(GmailDomain, StringComparison.OrdinalIgnoreCase)
            && string.Equals(identity.Email.Trim(), address, StringComparison.OrdinalIgnoreCase);
    }
}
