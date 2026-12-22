namespace MoviePicker.Api.Domain.Moderation;

public enum ModerationRule
{
    ViolentSexualHateful = 1,
    PersonWithoutConsent = 2,
    Impersonation = 3,
    Illegal = 4,
    SpamOrBot = 5
}

public static class ModerationRules
{
    public const string ViolentSexualHateful = "violent_sexual_hateful";
    public const string PersonWithoutConsent = "person_without_consent";
    public const string Impersonation = "impersonation";
    public const string Illegal = "illegal";
    public const string SpamOrBot = "spam_or_bot";

    private static readonly Dictionary<ModerationRule, string> Codes = new()
    {
        [ModerationRule.ViolentSexualHateful] = ViolentSexualHateful,
        [ModerationRule.PersonWithoutConsent] = PersonWithoutConsent,
        [ModerationRule.Impersonation] = Impersonation,
        [ModerationRule.Illegal] = Illegal,
        [ModerationRule.SpamOrBot] = SpamOrBot
    };

    public static readonly IReadOnlyList<string> PhotoCodes = [ViolentSexualHateful, PersonWithoutConsent, Impersonation, Illegal];

    public static readonly IReadOnlyList<string> AccountCodes = [.. PhotoCodes, SpamOrBot];

    public static string CodeOf(ModerationRule rule) => Codes[rule];

    public static int NumberOf(ModerationRule rule) => (int)rule;

    public static ModerationRule? ParsePhotoRule(string? code) =>
        code is not null && PhotoCodes.Contains(code) ? Parse(code) : null;

    public static ModerationRule? Parse(string? code)
    {
        foreach (var (rule, known) in Codes)
        {
            if (string.Equals(known, code, StringComparison.Ordinal))
                return rule;
        }
        return null;
    }
}
