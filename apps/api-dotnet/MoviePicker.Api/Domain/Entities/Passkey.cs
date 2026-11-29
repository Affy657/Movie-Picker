using MoviePicker.Api.Domain.Passkeys;

namespace MoviePicker.Api.Domain.Entities;

public sealed record Passkey
{
    public string Id { get; init; } = string.Empty;
    public string CredentialId { get; init; } = string.Empty;
    public byte[] PublicKey { get; init; } = [];
    public uint SignCount { get; init; }
    public Guid Aaguid { get; init; }
    public PasskeyAuthenticator Authenticator { get; init; }
    public string? Name { get; init; }
    public string? Browser { get; init; }
    public string? OperatingSystem { get; init; }
    public IReadOnlyList<string> Transports { get; init; } = Array.Empty<string>();
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? LastUsedAt { get; init; }
}
