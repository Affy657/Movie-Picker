namespace MoviePicker.Api.Domain.Entities;

public enum AvailabilityChoice
{
    Available,
    Maybe,
    Unavailable
}

public sealed record AvailabilitySlot(string Id, string Date, string Time, string? Note);

public sealed record AvailabilityAnswer(string UserId, string SlotId, AvailabilityChoice Choice);

public sealed record AvailabilityPoll
{
    public const int MinSlots = 2;

    public const int MaxSlots = 6;

    public const int MaxTitleLength = 60;

    public const int MaxNoteLength = 60;

    public string Id { get; init; } = string.Empty;
    public string AuthorUserId { get; init; } = string.Empty;
    public string? Title { get; init; }
    public IReadOnlyList<AvailabilitySlot> Slots { get; init; } = [];
    public IReadOnlyList<AvailabilityAnswer> Answers { get; init; } = [];
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset ClosesAt { get; init; }

    public bool IsOpen(DateTimeOffset now) => ClosesAt > now;

    public AvailabilitySlot? SlotOf(string slotId) =>
        Slots.FirstOrDefault(slot => string.Equals(slot.Id, slotId, StringComparison.Ordinal));

    public static DateTimeOffset ClosingTimeOf(IEnumerable<AvailabilitySlot> slots) =>
        slots.Select(StartOf).DefaultIfEmpty(DateTimeOffset.MinValue).Max();

    public static bool HasStarted(AvailabilitySlot slot, DateTimeOffset now) => StartOf(slot) <= now;

    private static DateTimeOffset StartOf(AvailabilitySlot slot) =>
        EventSchedule.TryGetStartUtc(slot.Date, slot.Time, out var start) ? start : DateTimeOffset.MinValue;
}
