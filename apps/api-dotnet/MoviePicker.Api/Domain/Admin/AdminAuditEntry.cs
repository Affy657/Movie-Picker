namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminAuditEntry
{
    public long Seq { get; init; }
    public DateTimeOffset At { get; init; }
    public string ActorUserId { get; init; } = string.Empty;
    public string Action { get; init; } = string.Empty;
    public string? TargetUserId { get; init; }
    public string? Reason { get; init; }
    public string? TraceId { get; init; }
    public DateTimeOffset? PreviousAt { get; init; }
    public string PreviousHash { get; init; } = string.Empty;
    public string Hash { get; init; } = string.Empty;
}
