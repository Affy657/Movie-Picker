namespace MoviePicker.Api.Domain.ServiceStatus;

public enum ServiceObjectiveKind
{
    Availability,
    Latency,
}

public sealed record ServiceObjectiveDay(long Requests, long GoodRequests);

public sealed record ServiceObjectiveReport(double Measured, double BudgetRemaining, IReadOnlyList<double?> BudgetRemainingByDay);

public static class ServiceObjectiveBudget
{
    public const int WindowDays = 28;
    public const double AvailabilityGoal = 0.995;
    public const double LatencyGoal = 0.95;
    public const int LatencyThresholdMs = 500;

    public static ServiceObjectiveReport? Report(double goal, IReadOnlyList<ServiceObjectiveDay> days)
    {
        var requests = days.Sum(day => day.Requests);
        if (requests == 0)
            return null;
        var allowedFailures = (1 - goal) * requests;
        var byDay = new List<double?>(days.Count);
        long failures = 0;
        var measuring = false;
        foreach (var day in days)
        {
            measuring |= day.Requests > 0;
            failures += FailuresOf(day);
            byDay.Add(measuring ? RemainingOf(failures, allowedFailures) : null);
        }
        return new ServiceObjectiveReport(1 - (double)failures / requests, RemainingOf(failures, allowedFailures), byDay);
    }

    private static long FailuresOf(ServiceObjectiveDay day) => Math.Max(0, day.Requests - day.GoodRequests);

    private static double RemainingOf(long failures, double allowedFailures) =>
        Math.Clamp(1 - failures / allowedFailures, 0, 1);
}
