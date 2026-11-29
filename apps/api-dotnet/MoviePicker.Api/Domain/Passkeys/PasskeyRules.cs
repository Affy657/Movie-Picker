using System.Text.RegularExpressions;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Domain.Passkeys;

public static partial class PasskeyRules
{
    public const int MaxPerAccount = 10;
    public const int NameMaxLength = 40;

    public static readonly TimeSpan PromptSnooze = TimeSpan.FromDays(30);

    public static string? CleanName(string? raw)
    {
        var cleaned = Whitespace().Replace(UserText.Clean(raw), " ");
        if (cleaned.Length == 0 || cleaned.Length > NameMaxLength || !UserText.HasVisibleCharacter(cleaned))
            return null;
        return cleaned;
    }

    public static bool CanRemove(User user, string passkeyId) =>
        !string.IsNullOrEmpty(user.PasswordHash)
        || user.Identities.Count > 0
        || user.Passkeys.Any(p => p.Id != passkeyId);

    public static bool HasSignInMethodBesides(User user, string provider) =>
        !string.IsNullOrEmpty(user.PasswordHash)
        || user.Passkeys.Count > 0
        || user.Identities.Any(i => i.Provider != provider);

    public static bool IsPromptDue(User user, DateTimeOffset now) =>
        user.Passkeys.Count == 0 && (user.PasskeyPromptSnoozedUntil is not { } until || until <= now);

    public static DateTimeOffset SnoozeEnd(DateTimeOffset now) => now + PromptSnooze;

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();
}
