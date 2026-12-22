using System.Globalization;

namespace MoviePicker.Api.Domain.Admin;

public static class AdminActionNames
{
    public const string ConsoleAccessDenied = "console_access_denied";
    public const string PasskeyAdded = "admin_passkey_added";
    public const string PasskeyRemoved = "admin_passkey_removed";
    public const string PasswordReset = "admin_password_reset";
    public const string PhotoRemoved = "admin_photo_removed";
    public const string PhotoDismissed = "admin_photo_dismissed";
    public const string AccountSuspended = "admin_account_suspended";
    public const string AccountReactivated = "admin_account_reactivated";
    public const string NotificationResent = "admin_notification_resent";
    public const string NotificationDismissed = "admin_notification_dismissed";

    private static readonly Dictionary<AdminAction, string> Names = new()
    {
        [AdminAction.ConsoleAccessDenied] = ConsoleAccessDenied,
        [AdminAction.AdminPasskeyAdded] = PasskeyAdded,
        [AdminAction.AdminPasskeyRemoved] = PasskeyRemoved,
        [AdminAction.AdminPasswordReset] = PasswordReset,
        [AdminAction.AdminPhotoRemoved] = PhotoRemoved,
        [AdminAction.AdminPhotoDismissed] = PhotoDismissed,
        [AdminAction.AdminAccountSuspended] = AccountSuspended,
        [AdminAction.AdminAccountReactivated] = AccountReactivated,
        [AdminAction.AdminNotificationResent] = NotificationResent,
        [AdminAction.AdminNotificationDismissed] = NotificationDismissed
    };

    public static IReadOnlyCollection<string> All => Names.Values;

    public static string Of(AdminAction action) =>
        Names.TryGetValue(action, out var name)
            ? name
            : "#" + ((int)action).ToString(CultureInfo.InvariantCulture);
}
