using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.AvatarFrames;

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
    public AdminMembersFigures Members { get; init; } = new();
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

public sealed class AdminMembersFigures
{
    public long ActiveInPeriod { get; init; }
    public long CreatedInPeriod { get; init; }
    public long CreatedInPreviousPeriod { get; init; }
}

public sealed class AdminEventsFigures
{
    public long CreatedInPeriod { get; init; }
    public long CreatedInPreviousPeriod { get; init; }
    public long FinishedInPeriod { get; init; }
}

public sealed class AdminPeopleFigures
{
    public long Count { get; init; }
    public long PreviousCount { get; init; }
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
    public string? TargetHandle { get; init; }
    public bool IsTargetDeleted { get; init; }
    public string? Reason { get; init; }
    public string? TraceId { get; init; }
    public string PreviousHash { get; init; } = string.Empty;
    public string Hash { get; init; } = string.Empty;

    public static AdminAuditEntryResponse From(AdminAuditEntry entry, UserCard? target) => new()
    {
        Seq = entry.Seq,
        At = entry.At,
        ActorUserId = entry.ActorUserId,
        Action = entry.Action,
        TargetUserId = entry.TargetUserId,
        TargetHandle = string.IsNullOrEmpty(target?.Handle) ? null : target.Handle,
        IsTargetDeleted = entry.TargetUserId is not null && target is null,
        Reason = entry.Reason,
        TraceId = entry.TraceId,
        PreviousHash = entry.PreviousHash,
        Hash = entry.Hash
    };
}

public sealed class AdminAccountsPageResponse
{
    public IReadOnlyList<AdminAccountResponse> Items { get; init; } = [];
    public long Total { get; init; }
    public AdminAccountCountsResponse Counts { get; init; } = new();
    public string? NextCursor { get; init; }
}

public sealed class AdminAccountCountsResponse
{
    public long All { get; init; }
    public long Members { get; init; }
    public long Guests { get; init; }
    public long Suspended { get; init; }
}

public sealed class AdminAccountResponse
{
    public string Id { get; init; } = string.Empty;
    public string? Handle { get; init; }
    public string DisplayName { get; init; } = string.Empty;
    public string? MaskedEmail { get; init; }
    public bool EmailVerified { get; init; }
    public IReadOnlyList<string> SignInMethods { get; init; } = [];
    public bool IsGuest { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? LastSeenAt { get; init; }
    public DateTimeOffset? GuestExpiresAt { get; init; }
    public DateTimeOffset? SuspendedAt { get; init; }
    public string AvatarId { get; init; } = string.Empty;
    public AvatarFrame? AvatarFrame { get; init; }

    public static AdminAccountResponse From(AdminAccountSummary account) => new()
    {
        Id = account.Id,
        Handle = string.IsNullOrEmpty(account.Handle) ? null : account.Handle,
        DisplayName = account.DisplayName,
        MaskedEmail = string.IsNullOrWhiteSpace(account.Email) ? null : EmailMasking.Mask(account.Email),
        EmailVerified = account.EmailVerified,
        SignInMethods = AdminAccountSignInMethods.Of(account.HasPasskey, account.HasPassword, account.IdentityProviders),
        IsGuest = account.IsGuest,
        CreatedAt = account.CreatedAt,
        LastSeenAt = account.LastSeenAt,
        GuestExpiresAt = account.GuestExpiresAt,
        SuspendedAt = account.SuspendedAt,
        AvatarId = account.AvatarId,
        AvatarFrame = account.AvatarFrame
    };
}

public sealed class AdminAccountsSearchRequest
{
    public const int DefaultLimit = 20;
    public const int MaxLimit = 50;

    [AllowedValues(AdminAccountKinds.All, AdminAccountKinds.Members, AdminAccountKinds.Guests, AdminAccountKinds.Suspended)]
    public string Kind { get; init; } = AdminAccountKinds.All;

    [AllowedValues(AdminAccountCreatedWithin.SevenDays, AdminAccountCreatedWithin.ThirtyDays, AdminAccountCreatedWithin.All)]
    public string CreatedWithin { get; init; } = AdminAccountCreatedWithin.All;

    [AllowedValues(AdminAccountSorts.Newest, AdminAccountSorts.LastSeen)]
    public string Sort { get; init; } = AdminAccountSorts.Newest;

    [StringLength(AdminAccountSearch.MaxLength)]
    public string? Q { get; init; }

    [StringLength(AdminAccountCursor.MaxEncodedLength)]
    public string? Cursor { get; init; }

    [Range(1, MaxLimit)]
    public int Limit { get; init; } = DefaultLimit;
}
