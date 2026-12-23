using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.AvatarFrames;

namespace MoviePicker.Api.Application.Ports;

public interface IAdminAccountRepository
{
    Task<AdminAccountPage> ListAsync(AdminAccountQuery query, CancellationToken ct = default);
}

public sealed record AdminAccountPage(IReadOnlyList<AdminAccountSummary> Items, long All, long Guests, long Suspended)
{
    public long Members => All - Guests;
}

public sealed record AdminAccountSummary
{
    public string Id { get; init; } = string.Empty;
    public string? Handle { get; init; }
    public string DisplayName { get; init; } = string.Empty;
    public string? Email { get; init; }
    public bool EmailVerified { get; init; }
    public bool HasPassword { get; init; }
    public bool HasPasskey { get; init; }
    public IReadOnlyList<string> IdentityProviders { get; init; } = [];
    public DateTimeOffset? GuestExpiresAt { get; init; }
    public bool IsGuest => GuestExpiresAt is not null;
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? LastSeenAt { get; init; }
    public DateTimeOffset? SuspendedAt { get; init; }
    public string AvatarId { get; init; } = string.Empty;
    public AvatarFrame? AvatarFrame { get; init; }
}
