namespace MoviePicker.Api.Domain.Entities;

public sealed record PresenceSnapshot(IReadOnlyList<ParticipantPresence> Participants, DateTimeOffset? ChangesAt);
