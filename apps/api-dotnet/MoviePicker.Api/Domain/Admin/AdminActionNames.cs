using System.Globalization;

namespace MoviePicker.Api.Domain.Admin;

public static class AdminActionNames
{
    private static readonly Dictionary<AdminAction, string> Names = new()
    {
        [AdminAction.ConsoleAccessDenied] = "console_access_denied"
    };

    public static IReadOnlyCollection<string> All => Names.Values;

    public static string Of(AdminAction action) =>
        Names.TryGetValue(action, out var name)
            ? name
            : "#" + ((int)action).ToString(CultureInfo.InvariantCulture);

    public static bool TryParse(string? name, out AdminAction action)
    {
        foreach (var (known, knownName) in Names)
        {
            if (string.Equals(knownName, name, StringComparison.Ordinal))
            {
                action = known;
                return true;
            }
        }
        action = default;
        return false;
    }
}
