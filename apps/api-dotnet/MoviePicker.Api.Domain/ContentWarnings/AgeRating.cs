namespace MoviePicker.Api.Domain.ContentWarnings;

public static class AgeRating
{
    public const int AllAudiences = 0;

    public const int Adult = 18;

    public const int NoAdultTitles = 16;

    public const string FrenchRegion = "FR";

    public static IReadOnlyList<int> HostLimits { get; } = [16, 12, 10, 0];

    private static readonly Dictionary<string, int> FrenchRatings = new(StringComparer.OrdinalIgnoreCase)
    {
        ["U"] = AllAudiences,
        ["TP"] = AllAudiences,
        ["0"] = AllAudiences,
        ["10"] = 10,
        ["-10"] = 10,
        ["12"] = 12,
        ["-12"] = 12,
        ["16"] = 16,
        ["-16"] = 16,
        ["18"] = Adult,
        ["-18"] = Adult,
    };

    private static readonly Dictionary<string, Dictionary<string, int>> ForeignRatings = new(StringComparer.OrdinalIgnoreCase)
    {
        ["GB"] = new(StringComparer.OrdinalIgnoreCase)
        {
            ["U"] = AllAudiences,
            ["PG"] = 10,
            ["12"] = 12,
            ["12A"] = 12,
            ["15"] = 16,
            ["18"] = Adult,
            ["R18"] = Adult,
        },
        ["US"] = new(StringComparer.OrdinalIgnoreCase)
        {
            ["G"] = AllAudiences,
            ["PG"] = 10,
            ["PG-13"] = 12,
            ["R"] = 16,
            ["NC-17"] = Adult,
            ["TV-Y"] = AllAudiences,
            ["TV-G"] = AllAudiences,
            ["TV-Y7"] = 10,
            ["TV-PG"] = 10,
            ["TV-14"] = 16,
            ["TV-MA"] = 16,
        },
        ["DE"] = new(StringComparer.OrdinalIgnoreCase)
        {
            ["0"] = AllAudiences,
            ["6"] = 10,
            ["12"] = 12,
            ["16"] = 16,
            ["18"] = Adult,
        },
    };

    public static IReadOnlyList<string> RatedRegions { get; } = [FrenchRegion, .. ForeignRatings.Keys];

    public static int? Of(IReadOnlyDictionary<string, string> ratingsByRegion)
    {
        if (ratingsByRegion.TryGetValue(FrenchRegion, out var french) && Known(FrenchRatings, french) is { } frenchAge)
            return frenchAge;

        return ForeignRatings
            .Select(region => ratingsByRegion.TryGetValue(region.Key, out var rating) ? Known(region.Value, rating) : null)
            .Max();
    }

    public static bool IsHostLimit(int limit) => HostLimits.Contains(limit);

    public static bool Exceeds(int? rating, int? limit) => rating is { } age && limit is { } max && age > max;

    private static int? Known(Dictionary<string, int> ratings, string? rating) =>
        rating is not null && ratings.TryGetValue(rating.Trim(), out var age) ? age : null;
}
