using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed record SubscribePushRequest
{
    [Required, Url, MaxLength(2048)]
    public string Endpoint { get; init; } = string.Empty;

    [Required, MaxLength(256)]
    public string P256dh { get; init; } = string.Empty;

    [Required, MaxLength(64)]
    public string Auth { get; init; } = string.Empty;
}

public sealed record UnsubscribePushRequest
{
    [Required, Url, MaxLength(2048)]
    public string Endpoint { get; init; } = string.Empty;
}

public sealed record NotificationTypePreference
{
    public string Type { get; init; } = string.Empty;
    public bool Enabled { get; init; }
}

public sealed record NotificationPreferencesResponse
{
    public IReadOnlyList<NotificationTypePreference> Preferences { get; init; } = [];
}

public sealed record NotificationTypePreferencePatch
{
    [Required]
    public string Type { get; init; } = string.Empty;

    [Required]
    public bool? Enabled { get; init; }
}

public sealed record PatchNotificationPreferencesRequest
{
    [NoEmptyItems]
    public IReadOnlyList<NotificationTypePreferencePatch> Preferences { get; init; } = [];
}

public sealed record UserNotificationItem
{
    public string Id { get; init; } = string.Empty;
    public string Type { get; init; } = string.Empty;
    public string? ActorHandle { get; init; }
    public string? ActorDisplayName { get; init; }
    public string? ActorAvatarId { get; init; }
    public AvatarFrame? ActorAvatarFrame { get; init; }
    public string? EventSlug { get; init; }
    public string? EventTitle { get; init; }
    public string? MovieTitle { get; init; }
    public string? ListId { get; init; }
    public string? ListName { get; init; }
    public bool ListInvitationPending { get; init; }
    public string? GroupId { get; init; }
    public string? GroupName { get; init; }
    public bool GroupInvitationPending { get; init; }
    public int? MovieTmdbId { get; init; }
    public MovieMediaType? MovieMediaType { get; init; }
    public IReadOnlyList<StreamingProviderResponse> Providers { get; init; } = [];
    public string? ReportedPhoto { get; init; }
    public bool IsRead { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
}

public sealed record StreamingProviderResponse
{
    public string Name { get; init; } = string.Empty;
    public string? LogoPath { get; init; }
}

public sealed record NotificationUnreadCountResponse
{
    public int UnreadCount { get; init; }
}

public sealed record NotificationInboxResponse
{
    public IReadOnlyList<UserNotificationItem> Items { get; init; } = [];
    public int UnreadCount { get; init; }
    public bool HasMore { get; init; }
}
