namespace MoviePicker.Api.Domain.Entities;

public enum AssistantTokenKind
{
    Access,
    Refresh
}

public sealed record AssistantToken
{
    public string Id { get; init; } = string.Empty;
    public string ConnectionId { get; init; } = string.Empty;
    public string UserId { get; init; } = string.Empty;
    public AssistantTokenKind Kind { get; init; }
    public string TokenHash { get; init; } = string.Empty;
    public IReadOnlyList<string> Scopes { get; init; } = [];
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset ExpiresAt { get; init; }
    public DateTimeOffset? ConsumedAt { get; init; }
}
