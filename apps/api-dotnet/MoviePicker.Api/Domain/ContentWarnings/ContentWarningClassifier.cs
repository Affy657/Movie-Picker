namespace MoviePicker.Api.Domain.ContentWarnings;

public static class ContentWarningClassifier
{
    private const int HorrorGenreId = 27;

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

    public static IReadOnlyList<ContentWarning> Classify(ContentSignals signals)
    {
        var warnings = new List<ContentWarning>(3);
        if (AgeRating.Of(signals.RatingsByRegion) >= AgeRating.Adult)
            warnings.Add(ContentWarning.Adult);
        if (signals.Keywords.Any(keyword => ViolenceKeywords.Contains(keyword.Trim())))
            warnings.Add(ContentWarning.Violence);
        if (signals.GenreIds.Contains(HorrorGenreId))
            warnings.Add(ContentWarning.Horror);
        return warnings;
    }
}
