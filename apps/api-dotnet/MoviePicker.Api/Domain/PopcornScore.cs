namespace MoviePicker.Api.Domain;

public static class PopcornScore
{
    public const int MaxScore = 10_000_000;
    public const int MaxSeconds = 21_600;
    public const int MaxPointsPerSecond = 250;
    public const int Allowance = 200;

    public static bool IsPlausible(int score, int seconds) =>
        score <= ((long)seconds * MaxPointsPerSecond) + Allowance;

    public static string WeekOf(DateTimeOffset utcNow)
    {
        var today = EventRecurrence.TodayInParis(utcNow);
        var sinceMonday = ((int)today.DayOfWeek + 6) % 7;
        return today.AddDays(-sinceMonday).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
    }
}
