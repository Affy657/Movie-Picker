namespace MoviePicker.Api.Domain.Admin;

public enum AdminAccountKind
{
    All,
    Members,
    Guests,
    Suspended
}

public enum AdminAccountSort
{
    Newest,
    LastSeen
}

public static class AdminAccountKinds
{
    public const string All = "all";
    public const string Members = "members";
    public const string Guests = "guests";
    public const string Suspended = "suspended";

    public static AdminAccountKind Parse(string? value) => value switch
    {
        Members => AdminAccountKind.Members,
        Guests => AdminAccountKind.Guests,
        Suspended => AdminAccountKind.Suspended,
        _ => AdminAccountKind.All
    };
}

public static class AdminAccountSorts
{
    public const string Newest = "newest";
    public const string LastSeen = "last_seen";

    public static AdminAccountSort Parse(string? value) =>
        value == LastSeen ? AdminAccountSort.LastSeen : AdminAccountSort.Newest;
}

public static class AdminAccountCreatedWithin
{
    public const string SevenDays = "7d";
    public const string ThirtyDays = "30d";
    public const string All = "all";

    public static DateTimeOffset? SinceOf(string? value, DateTimeOffset now) => value switch
    {
        SevenDays => AdminUsagePeriod.LastDays(7, now).From,
        ThirtyDays => AdminUsagePeriod.LastDays(30, now).From,
        _ => null
    };
}

public static class AdminAccountSignInMethods
{
    public const string Passkey = "passkey";
    public const string Password = "password";
    public const string Google = "google";
    public const string GitHub = "github";

    public static IReadOnlyList<string> Of(bool hasPasskey, bool hasPassword, IEnumerable<string> identityProviders)
    {
        var providers = identityProviders.ToHashSet(StringComparer.Ordinal);
        var methods = new List<string>();
        if (hasPasskey)
            methods.Add(Passkey);
        if (hasPassword)
            methods.Add(Password);
        if (providers.Contains(Google))
            methods.Add(Google);
        if (providers.Contains(GitHub))
            methods.Add(GitHub);
        return methods;
    }
}

public sealed record AdminAccountQuery(
    AdminAccountKind Kind,
    DateTimeOffset? CreatedSince,
    AdminAccountSearch? Search,
    AdminAccountSort Sort,
    AdminAccountCursor? After,
    int Limit);
