namespace MoviePicker.Api.Domain.Admin;

public sealed record AdminUsagePeriod(DateOnly Since, DateOnly Until, DateTimeOffset From, DateTimeOffset To)
{
    public const int DefaultDays = 30;
    public const int MaxDays = 90;

    public static AdminUsagePeriod LastDays(int days, DateTimeOffset now)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(days, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(days, MaxDays);

        var until = EventRecurrence.TodayInParis(now);
        var since = until.AddDays(1 - days);
        return new AdminUsagePeriod(since, until, ParisMidnight(since), ParisMidnight(until.AddDays(1)));
    }

    public (DateTimeOffset From, DateTimeOffset To) Before(DateTimeOffset now) => (From - (now - From), From);

    private static DateTimeOffset ParisMidnight(DateOnly day)
    {
        var local = day.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(local, EventSchedule.ParisTimeZone.GetUtcOffset(local)).ToUniversalTime();
    }
}
