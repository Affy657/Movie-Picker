namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminAuditHead(long LastSeq, string LastHash, DateTimeOffset LastAt);
