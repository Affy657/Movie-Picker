namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminAuditRecord(
    string ActorUserId,
    AdminAction Action,
    string? TargetUserId = null,
    string? Reason = null);
