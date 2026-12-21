using System.Globalization;
using CsCheck;
using MoviePicker.Api.Domain;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class EventSchedulePropertyTests
{
    private static readonly Gen<DateOnly> GenDate =
        Gen.Int[new DateOnly(2000, 1, 1).DayNumber, new DateOnly(2099, 12, 31).DayNumber].Select(DateOnly.FromDayNumber);

    private static readonly Gen<TimeOnly> GenClock =
        Gen.Select(Gen.Int[0, 23], Gen.Int[0, 59], (hour, minute) => new TimeOnly(hour, minute));

    private static readonly Gen<string> GenTimeAsTyped =
        Gen.Select(Gen.Int[-1, 25], Gen.Int[-1, 61], Gen.OneOf("{0:00}:{1:00}", "{0}:{1}", "{0}:{1:00}", "{0}h{1:00}", "{0:00}{1:00}"),
            (hour, minute, pattern) => string.Format(CultureInfo.InvariantCulture, pattern, hour, minute));

    private static string DateText(DateOnly date) => date.ToString(EventSchedule.DateFormat, CultureInfo.InvariantCulture);

    private static string ClockText(TimeOnly clock) => clock.ToString(EventSchedule.TimeFormat, CultureInfo.InvariantCulture);

    private static bool IsSkippedByTheSpringForwardChange(DateOnly date, TimeOnly clock) =>
        EventSchedule.ParisTimeZone.IsInvalidTime(date.ToDateTime(clock));

    [Fact]
    public void NightLength_WhateverTheRuntime_StaysBetweenThePendingDelayAndTheLongestNight() =>
        Gen.Select(Gen.Bool, Gen.Int).Sample((known, minutes) =>
        {
            var length = EventSchedule.NightLength(known ? minutes : null);

            Assert.InRange(length, EventSchedule.PendingDelay, EventSchedule.LongestNight);
        });

    [Fact]
    public void NightLength_LongerFilm_NeverGivesAShorterNight() =>
        Gen.Select(Gen.Int[-100, 1_000], Gen.Int[0, 1_000]).Sample((minutes, extra) =>
            Assert.True(EventSchedule.NightLength(minutes) <= EventSchedule.NightLength(minutes + extra)));

    [Fact]
    public void TryGetStartUtc_ParisClockThatExists_ReadsBackTheSameClockInParis() =>
        Gen.Select(GenDate, GenClock)
            .Where((date, clock) => !IsSkippedByTheSpringForwardChange(date, clock))
            .Sample((date, clock) =>
            {
                Assert.True(EventSchedule.TryGetStartUtc(DateText(date), ClockText(clock), out var startUtc));

                var paris = TimeZoneInfo.ConvertTime(startUtc, EventSchedule.ParisTimeZone);
                Assert.Equal(date.ToDateTime(clock), paris.DateTime);
            });

    [Fact]
    public void TryGetStartUtc_ParisClockSkippedInSpring_StartsOneHourLaterOnTheParisClock() =>
        Gen.Select(Gen.Int[2000, 2099], Gen.Int[0, 59]).Sample((year, minute) =>
        {
            var springForwardSunday = LastSundayOfMarch(year);
            var skippedClock = new TimeOnly(2, minute);
            Assert.True(IsSkippedByTheSpringForwardChange(springForwardSunday, skippedClock));

            Assert.True(EventSchedule.TryGetStartUtc(DateText(springForwardSunday), ClockText(skippedClock), out var startUtc));

            var paris = TimeZoneInfo.ConvertTime(startUtc, EventSchedule.ParisTimeZone);
            Assert.Equal(springForwardSunday.ToDateTime(skippedClock).AddHours(1), paris.DateTime);
        });

    private static DateOnly LastSundayOfMarch(int year)
    {
        var lastDayOfMarch = new DateOnly(year, 3, 31);
        return lastDayOfMarch.AddDays(-(int)lastDayOfMarch.DayOfWeek);
    }

    [Fact]
    public void TryGetStartUtc_LaterClockOnTheSameDay_NeverStartsEarlier_OutsideTheSpringForwardGap() =>
        Gen.Select(GenDate, GenClock, GenClock)
            .Where((date, first, second) =>
                !IsSkippedByTheSpringForwardChange(date, first) && !IsSkippedByTheSpringForwardChange(date, second))
            .Sample((date, first, second) =>
            {
                var (earlier, later) = first <= second ? (first, second) : (second, first);

                Assert.True(EventSchedule.TryGetStartUtc(DateText(date), ClockText(earlier), out var earlierStart));
                Assert.True(EventSchedule.TryGetStartUtc(DateText(date), ClockText(later), out var laterStart));
                Assert.True(earlierStart <= laterStart, $"{ClockText(later)} starts at {laterStart}, before {ClockText(earlier)} at {earlierStart}");
            });

    [Fact]
    public void WellFormedTimeOn_TimeItAccepts_IsWrittenHHmm_AndStartsAtTheSameInstant() =>
        Gen.Select(GenDate, GenTimeAsTyped).Sample((date, typed) =>
        {
            var written = EventSchedule.WellFormedTimeOn(DateText(date), typed);

            Assert.Equal(EventSchedule.TryGetStartUtc(DateText(date), typed, out var typedStart), written is not null);
            if (written is null)
                return;

            Assert.True(EventSchedule.IsWellFormedTime(written), $"'{typed}' was written '{written}'");
            Assert.True(EventSchedule.TryGetStartUtc(DateText(date), written, out var writtenStart));
            Assert.Equal(typedStart, writtenStart);
            Assert.Equal(written, EventSchedule.WellFormedTimeOn(DateText(date), written));
        });
}
