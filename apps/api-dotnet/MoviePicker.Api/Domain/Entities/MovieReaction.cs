namespace MoviePicker.Api.Domain.Entities;

public enum MovieReactionKind
{
    Love,
    Fire,
    Laugh,
    Scared,
    Bored,
    Unsure
}

public sealed record MovieReaction
{
    public string Id { get; init; } = string.Empty;
    public string EventId { get; init; } = string.Empty;
    public string MovieId { get; init; } = string.Empty;
    public string ParticipantId { get; init; } = string.Empty;
    public MovieReactionKind Reaction { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
}
