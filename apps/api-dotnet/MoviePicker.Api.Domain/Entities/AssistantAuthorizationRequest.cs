namespace MoviePicker.Api.Domain.Entities;

public sealed record AssistantAuthorizationRequest
{
    public string Id { get; init; } = string.Empty;
    public string ClientId { get; init; } = string.Empty;
    public string ClientName { get; init; } = string.Empty;
    public string RedirectUri { get; init; } = string.Empty;
    public string? State { get; init; }
    public string CodeChallenge { get; init; } = string.Empty;
    public IReadOnlyList<string> RequestedScopes { get; init; } = [];
    public string BindingHash { get; init; } = string.Empty;
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset ExpiresAt { get; init; }
    public DateTimeOffset? DecidedAt { get; init; }
    public string? UserId { get; init; }
    public IReadOnlyList<string> GrantedScopes { get; init; } = [];
    public string? CodeHash { get; init; }
    public DateTimeOffset? CodeExpiresAt { get; init; }
    public DateTimeOffset? CodeRedeemedAt { get; init; }
    public string? ConnectionId { get; init; }

    public bool IsOpen(DateTimeOffset now) => DecidedAt is null && ExpiresAt > now;
}
