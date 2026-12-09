namespace MoviePicker.Api.Domain;

public static class PopcornScore
{
    public const int MaxScore = 10_000_000;
    public const int MaxSeconds = 86_400;
    public const int MaxPointsPerSecond = 400;
    public const int Allowance = 200;

    public static bool IsPlausible(int score, int seconds) =>
        score <= ((long)seconds * MaxPointsPerSecond) + Allowance;

    public static string DayOf(DateTimeOffset utcNow) =>
        EventRecurrence.TodayInParis(utcNow).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
}
