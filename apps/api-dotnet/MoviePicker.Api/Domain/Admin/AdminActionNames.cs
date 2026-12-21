using System.Globalization;

namespace MoviePicker.Api.Domain.Admin;

public static class AdminActionNames
{
    public const string ConsoleAccessDenied = "console_access_denied";
    public const string PasskeyAdded = "admin_passkey_added";
    public const string PasskeyRemoved = "admin_passkey_removed";

    private static readonly Dictionary<AdminAction, string> Names = new()
    {
        [AdminAction.ConsoleAccessDenied] = ConsoleAccessDenied,
        [AdminAction.AdminPasskeyAdded] = PasskeyAdded,
        [AdminAction.AdminPasskeyRemoved] = PasskeyRemoved
    };

    public static IReadOnlyCollection<string> All => Names.Values;

    public static string Of(AdminAction action) =>
        Names.TryGetValue(action, out var name)
            ? name
            : "#" + ((int)action).ToString(CultureInfo.InvariantCulture);
}
