using System.Globalization;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Shared;

public static class EventStartPolicy
{
    public static void EnsureSchedulable(Event scheduled, DateTimeOffset utcNow)
    {
        StartOf(scheduled.Date, scheduled.Time, utcNow);

        if (scheduled.IsFinished(utcNow))
            throw Errors.EventDateTooEarly();
    }

    public static DateTimeOffset StartOf(string date, string time, DateTimeOffset utcNow)
    {
        if (!DateOnly.TryParseExact(date, EventSchedule.DateFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var day))
            throw Errors.InvalidDateFormat();

        if (!EventSchedule.IsWellFormedTime(time))
            throw Errors.InvalidTimeFormat();

        if (day > EventRecurrence.TodayInParis(utcNow).AddYears(EventSchedule.MaxYearsAhead))
            throw Errors.EventDateTooFar(EventSchedule.MaxYearsAhead);

        return EventSchedule.TryGetStartUtc(date, time, out var start) ? start : throw Errors.InvalidDateFormat();
    }

    public static string CleanTitle(string? raw)
    {
        var title = UserText.Clean(raw);
        if (!UserText.HasVisibleCharacter(title))
            throw Errors.EventTitleRequired();
        return title;
    }
}
