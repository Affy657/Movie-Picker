namespace MoviePicker.Api.Domain.Entities;

public static class NotificationPreferenceDefaults
{
    private static readonly Dictionary<UserNotificationType, bool> Values =
        new Dictionary<UserNotificationType, bool>
        {
            [UserNotificationType.NewFollower] = true,
            [UserNotificationType.MovieAdded] = false,
            [UserNotificationType.MoviePicked] = true,
            [UserNotificationType.ParticipantJoined] = true,
            [UserNotificationType.EventDeleted] = true,
            [UserNotificationType.EventReminder1h] = true,
            [UserNotificationType.EventReminder24h] = true,
            [UserNotificationType.EventInvitation] = true,
            [UserNotificationType.EventPending] = true,
            [UserNotificationType.MoviePickedManually] = true,
            [UserNotificationType.LetterboxdReconciliationPending] = true,
            [UserNotificationType.EventDateChanged] = true,
            [UserNotificationType.RatingReminder] = true,
            [UserNotificationType.ListInvitation] = true,
            [UserNotificationType.GroupInvitation] = true,
            [UserNotificationType.GroupNight] = true,
            [UserNotificationType.RemovedFromEvent] = true,
            [UserNotificationType.HostRoleReceived] = true,
            [UserNotificationType.GroupPoll] = true,
            [UserNotificationType.YearReview] = true,
            [UserNotificationType.StreamingArrival] = true,
        };

    public static bool For(UserNotificationType type)
    {
        if (Values.TryGetValue(type, out var value))
            return value;
        return true;
    }

    public static IReadOnlyDictionary<UserNotificationType, bool> All() =>
        Enum.GetValues<UserNotificationType>().ToDictionary(t => t, For);
}

public static class UserNotificationPreferenceExtensions
{
    public static bool NotifiesOn(this User user, UserNotificationType type) =>
        user.NotificationPreferences.TryGetValue(type, out var enabled)
            ? enabled
            : NotificationPreferenceDefaults.For(type);
}
