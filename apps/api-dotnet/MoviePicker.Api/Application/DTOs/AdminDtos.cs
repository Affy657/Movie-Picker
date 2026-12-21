using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.DTOs;

public sealed class AdminSessionResponse
{
    public string AuthMethod { get; init; } = string.Empty;
    public DateTimeOffset? WritableUntil { get; init; }
}

public sealed class AdminUsageResponse
{
    public DateOnly Since { get; init; }
    public DateOnly Until { get; init; }
    public int Days { get; init; }
    public bool HasCounts { get; init; }
    public AdminAccountsFigures Accounts { get; init; } = new();
    public AdminEventsFigures Events { get; init; } = new();
    public AdminPeopleFigures Arrivals { get; init; } = new();
    public AdminPeopleFigures Ratings { get; init; } = new();
    public IReadOnlyList<AdminFunnelStepResponse> Funnel { get; init; } = [];
}

public sealed class AdminAccountsFigures
{
    public long Total { get; init; }
    public long CreatedInPeriod { get; init; }
}

public sealed class AdminEventsFigures
{
    public long CreatedInPeriod { get; init; }
    public long FinishedInPeriod { get; init; }
}

public sealed class AdminPeopleFigures
{
    public long Count { get; init; }
    public long People { get; init; }
}

public sealed class AdminFunnelStepResponse
{
    public string Step { get; init; } = string.Empty;
    public string Source { get; init; } = string.Empty;
    public long Value { get; init; }

    public static AdminFunnelStepResponse From(UsageFunnelStep step) =>
        new() { Step = step.Key, Source = step.Source, Value = step.Value };
}

public sealed class AdminAuditPageResponse
{
    public const string IntactChain = "intact";
    public const string BrokenChain = "broken";

    public IReadOnlyList<AdminAuditEntryResponse> Items { get; init; } = [];
    public long? NextBefore { get; init; }
    public string Chain { get; init; } = IntactChain;
    public long? BrokenAtSeq { get; init; }
}

public sealed class AdminAuditEntryResponse
{
    public long Seq { get; init; }
    public DateTimeOffset At { get; init; }
    public string ActorUserId { get; init; } = string.Empty;
    public string Action { get; init; } = string.Empty;
    public string? TargetUserId { get; init; }
    public string? Reason { get; init; }
    public string? TraceId { get; init; }
    public string PreviousHash { get; init; } = string.Empty;
    public string Hash { get; init; } = string.Empty;

    public static AdminAuditEntryResponse From(AdminAuditEntry entry) => new()
    {
        Seq = entry.Seq,
        At = entry.At,
        ActorUserId = entry.ActorUserId,
        Action = AdminActionNames.Of(entry.Action),
        TargetUserId = entry.TargetUserId,
        Reason = entry.Reason,
        TraceId = entry.TraceId,
        PreviousHash = entry.PreviousHash,
        Hash = entry.Hash
    };
}
