using System.Globalization;
using CsCheck;
using MoviePicker.Api.Domain;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class PopcornScorePropertyTests
{
    private static readonly Gen<DateTimeOffset> GenInstant =
        Gen.Long[new DateTimeOffset(2000, 1, 1, 0, 0, 0, TimeSpan.Zero).ToUnixTimeSeconds(), new DateTimeOffset(2099, 12, 31, 0, 0, 0, TimeSpan.Zero).ToUnixTimeSeconds()]
            .Select(DateTimeOffset.FromUnixTimeSeconds);

    private static readonly Gen<int> GenSeconds = Gen.Int[0, PopcornScore.MaxSeconds];

    private static DateOnly WeekStart(DateTimeOffset instant) =>
        DateOnly.ParseExact(PopcornScore.WeekOf(instant), "yyyy-MM-dd", CultureInfo.InvariantCulture);

    [Fact]
    public void WeekOf_AnyInstant_IsTheMondayThatStartsItsParisWeek() =>
        GenInstant.Sample(instant =>
        {
            var monday = WeekStart(instant);
            var parisDay = EventRecurrence.TodayInParis(instant);

            Assert.Equal(DayOfWeek.Monday, monday.DayOfWeek);
            Assert.InRange(parisDay.DayNumber - monday.DayNumber, 0, 6);
        });

    [Fact]
    public void WeekOf_TwoInstantsOnParisDaysOfTheSameWeek_ShareTheirWeek() =>
        Gen.Select(GenInstant, Gen.Int[0, 7 * 24 * 60]).Sample((instant, minutesLater) =>
        {
            var later = instant.AddMinutes(minutesLater);
            var sameParisWeek = WeekStart(instant).AddDays(7) > EventRecurrence.TodayInParis(later);

            Assert.Equal(sameParisWeek, WeekStart(instant) == WeekStart(later));
        });

    [Fact]
    public void IsPlausible_AcceptsExactlyTheScoresAtMostTheBestRatePlusTheAllowance() =>
        Gen.Select(GenSeconds, Gen.Int[-1_000, 1_000]).Sample((seconds, gap) =>
        {
            var ceiling = (seconds * PopcornScore.MaxPointsPerSecond) + PopcornScore.Allowance;

            Assert.Equal(gap <= 0, PopcornScore.IsPlausible(ceiling + gap, seconds));
        });

    [Fact]
    public void IsPlausible_PlausibleScore_StaysPlausibleWithALowerScoreOrMoreTime() =>
        Gen.Select(Gen.Int[0, PopcornScore.MaxScore], GenSeconds, Gen.Int[0, 100_000], Gen.Int[0, 600])
            .Where((score, seconds, _, _) => PopcornScore.IsPlausible(score, seconds))
            .Sample((score, seconds, fewerPoints, moreSeconds) =>
            {
                Assert.True(PopcornScore.IsPlausible(score - fewerPoints, seconds));
                Assert.True(PopcornScore.IsPlausible(score, seconds + moreSeconds));
            });
}
