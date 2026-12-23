using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Domain.Entities;

public enum UserNotificationType
{
    NewFollower = 1,
    MovieAdded = 2,
    MoviePicked = 3,
    ParticipantJoined = 4,
    EventDeleted = 5,
    EventReminder1h = 6,
    EventReminder24h = 7,
    EventInvitation = 8,
    EventPending = 9,
    MoviePickedManually = 10,
    LetterboxdReconciliationPending = 11,
    EventDateChanged = 12,
    RatingReminder = 13,
    ListInvitation = 14,
    GroupInvitation = 15,
    GroupNight = 16,
    RemovedFromEvent = 17,
    HostRoleReceived = 18,
    GroupPoll = 19,
    YearReview = 20,
    StreamingArrival = 21,
    PhotoReported = 22,
    AccountCreated = 23,
    ModerationEmailFailed = 24,
    NotificationFailed = 25
}

public sealed record UserNotification
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(90);

    public string Id { get; init; } = string.Empty;
    public string UserId { get; init; } = string.Empty;
    public UserNotificationType Type { get; init; }
    public string? ActorHandle { get; init; }
    public string? ActorDisplayName { get; init; }
    public string? ActorAvatarId { get; init; }
    public string? EventId { get; init; }
    public string? EventSlug { get; init; }
    public string? EventTitle { get; init; }
    public string? MovieTitle { get; init; }
    public string? ListId { get; init; }
    public string? ListName { get; init; }
    public string? GroupId { get; init; }
    public string? GroupName { get; init; }
    public int? TmdbId { get; init; }
    public MovieMediaType? MediaType { get; init; }
    public IReadOnlyList<StreamingProvider> Providers { get; init; } = [];
    public ReportedPhotoKind? ReportedPhoto { get; init; }
    public bool IsRead { get; init; }
    public bool IsWithheld { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
}
