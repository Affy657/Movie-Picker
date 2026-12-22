namespace MoviePicker.Api.Domain.Entities;

public sealed record Participant
{
    public string Id { get; init; } = string.Empty;
    public string EventId { get; init; } = string.Empty;
    public string Pseudo { get; init; } = string.Empty;

    public string? UserId { get; init; }

    public bool IsGuest { get; init; }

    public DateTimeOffset? RatingPromptedAt { get; init; }

    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; init; }
}
