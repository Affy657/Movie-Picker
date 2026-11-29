namespace MoviePicker.Api.Domain.ContentWarnings;

public static class ContentWarningClassifier
{
    private const string FrenchRegion = "FR";
    private const int HorrorGenreId = 27;

    private static readonly HashSet<string> FrenchAdultRatings = new(StringComparer.OrdinalIgnoreCase) { "18", "-18" };

    private static readonly Dictionary<string, HashSet<string>> ForeignAdultRatings = new(StringComparer.OrdinalIgnoreCase)
    {
        ["GB"] = new(StringComparer.OrdinalIgnoreCase) { "18", "R18" },
        ["US"] = new(StringComparer.OrdinalIgnoreCase) { "NC-17" },
        ["DE"] = new(StringComparer.OrdinalIgnoreCase) { "18" },
    };

    private static readonly HashSet<string> ViolenceKeywords = new(StringComparer.OrdinalIgnoreCase)
    {
        "violence",
        "graphic violence",
        "extreme violence",
        "brutal violence",
        "ultraviolence",
        "gore",
        "splatter",
        "torture",
        "brutality",
        "massacre",
        "mass murder",
        "bloodbath",
    };

    public static IReadOnlyList<string> RatedRegions { get; } = [FrenchRegion, .. ForeignAdultRatings.Keys];

    public static IReadOnlyList<ContentWarning> Classify(ContentSignals signals)
    {
        var warnings = new List<ContentWarning>(3);
        if (IsAdult(signals.RatingsByRegion))
            warnings.Add(ContentWarning.Adult);
        if (signals.Keywords.Any(keyword => ViolenceKeywords.Contains(keyword.Trim())))
            warnings.Add(ContentWarning.Violence);
        if (signals.GenreIds.Contains(HorrorGenreId))
            warnings.Add(ContentWarning.Horror);
        return warnings;
    }

    private static bool IsAdult(IReadOnlyDictionary<string, string> ratings)
    {
        if (ratings.TryGetValue(FrenchRegion, out var french) && !string.IsNullOrWhiteSpace(french))
            return FrenchAdultRatings.Contains(french.Trim());

        return ForeignAdultRatings.Any(region =>
            ratings.TryGetValue(region.Key, out var rating) && rating is not null && region.Value.Contains(rating.Trim()));
    }
}
