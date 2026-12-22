using System.Globalization;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public static class YearReviewCalendar
{
    public const int OpeningMonth = 12;

    public static bool IsOpen(int year, DateTimeOffset now) =>
        year >= DateTime.MinValue.Year
        && year <= now.UtcDateTime.Year
        && now >= OpeningOf(year);

    public static DateTimeOffset OpeningOf(int year) => new(year, OpeningMonth, 1, 0, 0, 0, TimeSpan.Zero);

    public static bool IsSettled(int year, DateTimeOffset now) => year < DateTime.MaxValue.Year && now >= SettlingOf(year);

    public static DateTimeOffset SettlingOf(int year) => new(year + 1, 1, 1, 0, 0, 0, TimeSpan.Zero);

    public static IReadOnlyList<int> YearsOf(IEnumerable<Event> nights, DateTimeOffset now) =>
        nights
            .Where(night => night.HasWinner && night.IsOver(now))
            .Select(night => YearOf(night.Date))
            .OfType<int>()
            .Where(year => IsOpen(year, now))
            .Distinct()
            .ToList();

    private static int? YearOf(string date) =>
        date.Length >= 5 && date[4] == '-' && int.TryParse(date.AsSpan(0, 4), NumberStyles.None, CultureInfo.InvariantCulture, out var year)
            ? year
            : null;

    public static bool Holds(Event night, int year, DateTimeOffset now) =>
        night.HasWinner
        && night.IsOver(now)
        && night.Date.StartsWith(year.ToString("D4", CultureInfo.InvariantCulture) + "-", StringComparison.Ordinal);

    public static List<Event> InOrder(IEnumerable<Event> nights) =>
        nights
            .OrderBy(night => night.Date, StringComparer.Ordinal)
            .ThenBy(night => night.Time, StringComparer.Ordinal)
            .ToList();
}
