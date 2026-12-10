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
