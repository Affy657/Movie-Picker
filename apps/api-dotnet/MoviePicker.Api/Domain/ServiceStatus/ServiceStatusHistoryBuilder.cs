namespace MoviePicker.Api.Domain.ServiceStatus;

public static class ServiceStatusHistoryBuilder
{
    public const int DayCount = 90;

    public const int IncidentMinimumSlots = 2;

    public static readonly TimeSpan ProbeInterval = TimeSpan.FromMinutes(5);

    private static readonly int SlotMinutes = (int)ProbeInterval.TotalMinutes;

    private static readonly ServiceComponent[] Components = Enum.GetValues<ServiceComponent>();

    public static DateTimeOffset WindowStart(DateTimeOffset now)
    {
        var firstDay = EventRecurrence.TodayInParis(now).AddDays(1 - DayCount);
        return ParisMidnight(firstDay);
    }

    public static ServiceStatusHistory Build(IReadOnlyList<ServiceStatusSample> samples, DateTimeOffset now)
    {
        var slots = SlotsOf(samples, now);
        return new ServiceStatusHistory(DaysOf(slots, now), IncidentsOf(slots, now));
    }

    private sealed record Slot(DateTimeOffset At, DateOnly Date, bool? Site, bool? Api, bool? Database, int? LatencyMs, string? Version)
    {
        public bool? StateOf(ServiceComponent component) => component switch
        {
            ServiceComponent.Site => Site,
            ServiceComponent.Api => Api,
            _ => Database,
        };
    }

    private static List<Slot> SlotsOf(IReadOnlyList<ServiceStatusSample> samples, DateTimeOffset now)
    {
        var windowStart = WindowStart(now);
        var kept = OnePerSlot(samples
            .Where(sample => sample.At >= windowStart && sample.At <= now)
            .OrderBy(sample => sample.At));

        var slots = new List<Slot>();
        for (var index = 0; index < kept.Count; index++)
        {
            var sample = kept[index];
            slots.Add(new Slot(sample.At, ParisDate(sample.At), sample.SiteUp, sample.ApiUp, sample.DatabaseUp, sample.ApiLatencyMs, sample.Version));
            var missed = index + 1 < kept.Count
                ? MissedSlotsBetween(sample.At, kept[index + 1].At)
                : MissedSlotsBefore(sample.At, now);
            slots.AddRange(Enumerable.Range(1, missed).Select(step => MissedSlot(sample.At + (ProbeInterval * step))));
        }

        return slots;
    }

    private static List<ServiceStatusSample> OnePerSlot(IEnumerable<ServiceStatusSample> ordered)
    {
        var kept = new List<ServiceStatusSample>();
        foreach (var sample in ordered)
        {
            if (kept.Count == 0 || sample.At - kept[^1].At >= ProbeInterval / 2)
            {
                kept.Add(sample);
            }
        }

        return kept;
    }

    private static int MissedSlotsBetween(DateTimeOffset previous, DateTimeOffset next) =>
        Math.Max(0, (int)Math.Round((next - previous) / ProbeInterval, MidpointRounding.AwayFromZero) - 1);

    private static int MissedSlotsBefore(DateTimeOffset last, DateTimeOffset now) =>
        Math.Max(0, (int)Math.Floor((now - last) / ProbeInterval) - 1);

    private static Slot MissedSlot(DateTimeOffset at) =>
        new(at, ParisDate(at), Site: null, Api: false, Database: null, LatencyMs: null, Version: null);

    private static List<ServiceStatusDay> DaysOf(List<Slot> slots, DateTimeOffset now)
    {
        var byDate = slots.ToLookup(slot => slot.Date);
        var today = EventRecurrence.TodayInParis(now);
        return Enumerable.Range(1 - DayCount, DayCount)
            .Select(offset => today.AddDays(offset))
            .Select(date => DayOf(date, byDate[date].ToList()))
            .ToList();
    }

    private static ServiceStatusDay DayOf(DateOnly date, List<Slot> slots) =>
        new(
            date,
            ComponentDay(slots, ServiceComponent.Site),
            ComponentDay(slots, ServiceComponent.Api),
            ComponentDay(slots, ServiceComponent.Database),
            Median(slots.Where(slot => slot.LatencyMs is not null).Select(slot => slot.LatencyMs!.Value).ToList()),
            slots.Select(slot => slot.Version).OfType<string>().Distinct(StringComparer.Ordinal).ToList());

    private static ServiceComponentDay ComponentDay(List<Slot> slots, ServiceComponent component)
    {
        var states = slots.Select(slot => slot.StateOf(component)).Where(state => state is not null).ToList();
        return new ServiceComponentDay(states.Count * SlotMinutes, states.Count(state => state == false) * SlotMinutes);
    }

    private static int? Median(List<int> values)
    {
        if (values.Count == 0)
            return null;

        values.Sort();
        var middle = values.Count / 2;
        return values.Count % 2 == 1
            ? values[middle]
            : (int)Math.Round((values[middle - 1] + values[middle]) / 2.0, MidpointRounding.AwayFromZero);
    }

    private static List<ServiceIncident> IncidentsOf(List<Slot> slots, DateTimeOffset now) =>
        Components
            .SelectMany(component => IncidentsOf(slots, component, now))
            .OrderByDescending(incident => incident.StartedAt)
            .ToList();

    private static IEnumerable<ServiceIncident> IncidentsOf(List<Slot> slots, ServiceComponent component, DateTimeOffset now)
    {
        var measured = slots.Where(slot => slot.StateOf(component) is not null).ToList();
        var index = 0;
        while (index < measured.Count)
        {
            if (measured[index].StateOf(component) == true)
            {
                index++;
                continue;
            }

            var runEnd = index;
            while (runEnd < measured.Count && measured[runEnd].StateOf(component) == false)
                runEnd++;

            if (runEnd - index >= IncidentMinimumSlots)
                yield return IncidentOf(slots, component, measured[index], runEnd < measured.Count ? measured[runEnd] : null, now);
            index = runEnd;
        }
    }

    private static ServiceIncident IncidentOf(List<Slot> slots, ServiceComponent component, Slot first, Slot? recovery, DateTimeOffset now)
    {
        var endedAt = recovery?.At;
        var duration = (int)Math.Round(((endedAt ?? now) - first.At).TotalMinutes, MidpointRounding.AwayFromZero);
        var version = slots.LastOrDefault(slot => slot.At <= first.At && slot.Version is not null)?.Version;
        return new ServiceIncident(component, first.At, endedAt, duration, version);
    }

    private static DateOnly ParisDate(DateTimeOffset at) => EventRecurrence.TodayInParis(at);

    private static DateTimeOffset ParisMidnight(DateOnly date)
    {
        var local = date.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(local, EventSchedule.ParisTimeZone.GetUtcOffset(local));
    }
}
