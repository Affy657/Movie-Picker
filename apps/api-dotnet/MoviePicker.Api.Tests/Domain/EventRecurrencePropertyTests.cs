using CsCheck;
using MoviePicker.Api.Domain;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class EventRecurrencePropertyTests
{
    private static readonly Gen<DateOnly> GenDate =
        Gen.Int[new DateOnly(2000, 1, 1).DayNumber, new DateOnly(2100, 12, 31).DayNumber].Select(DateOnly.FromDayNumber);

    private static readonly Gen<int?> GenAnchorDay =
        Gen.Select(Gen.Bool, Gen.Int[1, 31], (anchored, day) => anchored ? day : (int?)null);

    private static readonly Gen<(DateOnly Current, DateOnly NotBefore, int? AnchorDay)> GenSeries =
        Gen.Select(GenDate, Gen.Int[-60, 1_500], GenAnchorDay, (current, daysToNotBefore, anchorDay) =>
            (current, current.AddDays(daysToNotBefore), anchorDay));

    private static int PeriodInDays(RecurrenceFrequency frequency) => frequency == RecurrenceFrequency.Weekly ? 7 : 14;

    private static int MonthsBetween(DateOnly from, DateOnly to) => ((to.Year - from.Year) * 12) + to.Month - from.Month;

    [Fact]
    public void NextDate_AnyFrequency_LandsStrictlyAfterBothTheCurrentDateAndTheBoundary() =>
        Gen.Select(GenSeries, Gen.Enum<RecurrenceFrequency>()).Sample((series, frequency) =>
        {
            var next = EventRecurrence.NextDate(series.Current, frequency, series.NotBefore, series.AnchorDay);

            if (next is { } date)
            {
                Assert.True(date > series.Current, $"{date} is not after {series.Current}");
                Assert.True(date > series.NotBefore, $"{date} is not after {series.NotBefore}");
            }
        });

    [Fact]
    public void NextDate_WeeklyOrBiweekly_IsTheFirstOccurrenceOfTheSeriesAfterTheBoundary() =>
        Gen.Select(GenSeries, Gen.OneOf(RecurrenceFrequency.Weekly, RecurrenceFrequency.Biweekly)).Sample((series, frequency) =>
        {
            var period = PeriodInDays(frequency);

            var next = EventRecurrence.NextDate(series.Current, frequency, series.NotBefore, series.AnchorDay);

            var steps = Math.Max(1, ((series.NotBefore.DayNumber - series.Current.DayNumber) / period) + 1);
            Assert.Equal(steps <= EventRecurrence.MaxCatchUpSteps ? series.Current.AddDays(period * steps) : null, next);
        });

    [Fact]
    public void NextDate_Monthly_FallsOnTheAnchorDayOrTheLastDayOfAShorterMonth() =>
        GenSeries.Sample(series =>
        {
            var next = EventRecurrence.NextDate(series.Current, RecurrenceFrequency.Monthly, series.NotBefore, series.AnchorDay);

            if (next is { } date)
            {
                var anchorDay = series.AnchorDay ?? series.Current.Day;
                Assert.Equal(Math.Min(anchorDay, DateTime.DaysInMonth(date.Year, date.Month)), date.Day);
            }
        });

    [Fact]
    public void NextDate_Monthly_SkipsNoMonthThatWouldStillHaveBeenAfterTheBoundary() =>
        GenSeries.Sample(series =>
        {
            var next = EventRecurrence.NextDate(series.Current, RecurrenceFrequency.Monthly, series.NotBefore, series.AnchorDay);

            Assert.NotNull(next);
            var monthsAhead = MonthsBetween(series.Current, next.Value);
            Assert.InRange(monthsAhead, 1, EventRecurrence.MaxCatchUpSteps);
            if (monthsAhead > 1)
            {
                var previousMonth = next.Value.AddMonths(-1);
                var anchorDay = series.AnchorDay ?? series.Current.Day;
                var previousOccurrence = new DateOnly(
                    previousMonth.Year,
                    previousMonth.Month,
                    Math.Min(anchorDay, DateTime.DaysInMonth(previousMonth.Year, previousMonth.Month)));
                Assert.True(previousOccurrence <= series.NotBefore, $"{previousOccurrence} was already after {series.NotBefore}");
            }
        });

    [Fact]
    public void NextDate_WeeklyOrBiweekly_KeepsTheWeekdayOfTheSeries() =>
        Gen.Select(GenSeries, Gen.OneOf(RecurrenceFrequency.Weekly, RecurrenceFrequency.Biweekly)).Sample((series, frequency) =>
        {
            var next = EventRecurrence.NextDate(series.Current, frequency, series.NotBefore, series.AnchorDay);

            if (next is { } date)
                Assert.Equal(series.Current.DayOfWeek, date.DayOfWeek);
        });
}
