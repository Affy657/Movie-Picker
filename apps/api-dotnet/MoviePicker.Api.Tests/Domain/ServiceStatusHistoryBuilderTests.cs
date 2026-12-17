using MoviePicker.Api.Domain.ServiceStatus;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class ServiceStatusHistoryBuilderTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 17, 11, 0, 0, TimeSpan.Zero);

    private static ServiceStatusSample Up(DateTimeOffset at, int latencyMs = 150, string? version = "1.75.0") =>
        new(at, SiteUp: true, ApiUp: true, DatabaseUp: true, ApiLatencyMs: latencyMs, Version: version);

    private static IEnumerable<ServiceStatusSample> EveryFiveMinutes(
        DateTimeOffset from, int count, Func<DateTimeOffset, ServiceStatusSample> sample) =>
        Enumerable.Range(0, count).Select(index => sample(from.AddMinutes(5 * index)));

    private static ServiceStatusDay Today(ServiceStatusHistory history) => history.Days[^1];

    [Fact]
    public void Build_NoSample_ReturnsNinetyDaysWithoutMeasureAndNoIncident()
    {
        var history = ServiceStatusHistoryBuilder.Build([], Now);

        Assert.Equal(ServiceStatusHistoryBuilder.DayCount, history.Days.Count);
        Assert.Equal(new DateOnly(2026, 12, 17), Today(history).Date);
        Assert.Equal(new DateOnly(2026, 9, 19), history.Days[0].Date);
        Assert.All(history.Days, day =>
        {
            Assert.Equal(0, day.Api.MeasuredMinutes);
            Assert.Null(day.MedianLatencyMs);
        });
        Assert.Empty(history.Incidents);
    }

    [Fact]
    public void Build_SamplesEveryFiveMinutes_CountsFiveMeasuredMinutesEachAndNoDowntime()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-55), 12, at => Up(at)).ToList();

        var today = Today(ServiceStatusHistoryBuilder.Build(samples, Now));

        Assert.Equal(new ServiceComponentDay(60, 0), today.Api);
        Assert.Equal(new ServiceComponentDay(60, 0), today.Site);
        Assert.Equal(new ServiceComponentDay(60, 0), today.Database);
    }

    [Fact]
    public void Build_SameProbeDeliveredTwice_CountsItOnceAndOpensNoIncident()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-20), 5, at => Up(at)).ToList();
        samples[2] = samples[2] with { ApiUp = false, DatabaseUp = null };
        samples.Add(samples[2] with { At = samples[2].At.AddSeconds(20) });

        var history = ServiceStatusHistoryBuilder.Build(samples, Now);

        Assert.Equal(new ServiceComponentDay(25, 5), Today(history).Api);
        Assert.Empty(history.Incidents);
    }

    [Fact]
    public void Build_SingleFailedSample_CountsFiveDownMinutesWithoutIncident()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-20), 5, at => Up(at)).ToList();
        samples[2] = samples[2] with { DatabaseUp = false };

        var history = ServiceStatusHistoryBuilder.Build(samples, Now);

        Assert.Equal(5, Today(history).Database.DownMinutes);
        Assert.Empty(history.Incidents);
    }

    [Fact]
    public void Build_TwoFailedSamplesInARow_OpensAnIncidentClosedByTheNextAnsweringSample()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-30), 7, at => Up(at)).ToList();
        samples[2] = samples[2] with { SiteUp = false };
        samples[3] = samples[3] with { SiteUp = false };

        var incident = Assert.Single(ServiceStatusHistoryBuilder.Build(samples, Now).Incidents);

        Assert.Equal(ServiceComponent.Site, incident.Component);
        Assert.Equal(Now.AddMinutes(-20), incident.StartedAt);
        Assert.Equal(Now.AddMinutes(-10), incident.EndedAt);
        Assert.Equal(10, incident.DurationMinutes);
        Assert.Equal("1.75.0", incident.Version);
    }

    [Fact]
    public void Build_FailureStillGoingOn_LeavesTheIncidentOpenUntilNow()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-15), 4, at => Up(at)).ToList();
        samples[2] = samples[2] with { DatabaseUp = false };
        samples[3] = samples[3] with { DatabaseUp = false };

        var incident = Assert.Single(ServiceStatusHistoryBuilder.Build(samples, Now).Incidents);

        Assert.Equal(ServiceComponent.Database, incident.Component);
        Assert.Null(incident.EndedAt);
        Assert.Equal(5, incident.DurationMinutes);
    }

    [Fact]
    public void Build_SlotsWithoutAnySample_CountAsTheApiNotAnsweringAndOpenAnIncident()
    {
        List<ServiceStatusSample> samples = [Up(Now.AddMinutes(-60)), Up(Now.AddMinutes(-40))];

        var history = ServiceStatusHistoryBuilder.Build(samples, Now.AddMinutes(-35));

        Assert.Equal(new ServiceComponentDay(25, 15), Today(history).Api);
        Assert.Equal(new ServiceComponentDay(10, 0), Today(history).Site);
        var incident = Assert.Single(history.Incidents);
        Assert.Equal(ServiceComponent.Api, incident.Component);
        Assert.Equal(Now.AddMinutes(-55), incident.StartedAt);
        Assert.Equal(Now.AddMinutes(-40), incident.EndedAt);
        Assert.Equal(15, incident.DurationMinutes);
    }

    [Fact]
    public void Build_NoSampleSinceTheLastOne_CountsTheMissedSlotsUpToNow()
    {
        List<ServiceStatusSample> samples = [Up(Now.AddMinutes(-20))];

        var history = ServiceStatusHistoryBuilder.Build(samples, Now);

        Assert.Equal(15, Today(history).Api.DownMinutes);
        var incident = Assert.Single(history.Incidents);
        Assert.Null(incident.EndedAt);
        Assert.Equal(Now.AddMinutes(-15), incident.StartedAt);
    }

    [Fact]
    public void Build_NextProbeNotDueYet_CountsNoMissedSlot()
    {
        List<ServiceStatusSample> samples = [Up(Now.AddMinutes(-9))];

        var history = ServiceStatusHistoryBuilder.Build(samples, Now);

        Assert.Equal(0, Today(history).Api.DownMinutes);
        Assert.Empty(history.Incidents);
    }

    [Fact]
    public void Build_ProbeArrivingALittleLate_CountsNoMissedSlot()
    {
        List<ServiceStatusSample> samples = [Up(Now.AddMinutes(-17)), Up(Now.AddMinutes(-10)), Up(Now.AddMinutes(-3))];

        Assert.Equal(0, Today(ServiceStatusHistoryBuilder.Build(samples, Now)).Api.DownMinutes);
    }

    [Fact]
    public void Build_ApiUnreachable_LeavesTheDatabaseUnmeasured()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-10), 3, at => Up(at)).ToList();
        samples[1] = samples[1] with { ApiUp = false, DatabaseUp = null, ApiLatencyMs = null };

        var today = Today(ServiceStatusHistoryBuilder.Build(samples, Now));

        Assert.Equal(new ServiceComponentDay(15, 5), today.Api);
        Assert.Equal(new ServiceComponentDay(10, 0), today.Database);
    }

    [Fact]
    public void Build_SamplesOnSeveralDays_SplitsThemByParisDate()
    {
        var lateEvening = new DateTimeOffset(2026, 12, 15, 22, 55, 0, TimeSpan.Zero);
        var samples = EveryFiveMinutes(lateEvening, 3, at => Up(at)).ToList();

        var history = ServiceStatusHistoryBuilder.Build(samples, lateEvening.AddMinutes(12));

        Assert.Equal(new DateOnly(2026, 12, 16), history.Days[^1].Date);
        Assert.Equal(5, history.Days[^2].Api.MeasuredMinutes);
        Assert.Equal(10, history.Days[^1].Api.MeasuredMinutes);
    }

    [Fact]
    public void Build_SamplesOlderThanTheWindow_AreLeftOut()
    {
        List<ServiceStatusSample> samples = [Up(Now.AddDays(-120)), Up(Now.AddMinutes(-2))];

        var history = ServiceStatusHistoryBuilder.Build(samples, Now);

        Assert.Equal(5, history.Days.Sum(day => day.Api.MeasuredMinutes));
        Assert.Empty(history.Incidents);
    }

    [Fact]
    public void Build_Latencies_GiveTheMedianOfTheDay()
    {
        List<ServiceStatusSample> samples =
        [
            Up(Now.AddMinutes(-15), latencyMs: 400),
            Up(Now.AddMinutes(-10), latencyMs: 100),
            Up(Now.AddMinutes(-5), latencyMs: 200),
            Up(Now, latencyMs: 300),
        ];

        Assert.Equal(250, Today(ServiceStatusHistoryBuilder.Build(samples, Now)).MedianLatencyMs);
    }

    [Fact]
    public void Build_VersionsServedDuringTheDay_AreListedOnceInOrder()
    {
        List<ServiceStatusSample> samples =
        [
            Up(Now.AddMinutes(-15), version: "1.74.0"),
            Up(Now.AddMinutes(-10), version: null),
            Up(Now.AddMinutes(-5), version: "1.75.0"),
            Up(Now, version: "1.75.0"),
        ];

        Assert.Equal(["1.74.0", "1.75.0"], Today(ServiceStatusHistoryBuilder.Build(samples, Now)).Versions);
    }

    [Fact]
    public void Build_SeveralIncidents_ListsTheNewestFirst()
    {
        var samples = EveryFiveMinutes(Now.AddMinutes(-60), 13, at => Up(at)).ToList();
        foreach (var index in new[] { 1, 2, 8, 9 })
            samples[index] = samples[index] with { SiteUp = false };

        var incidents = ServiceStatusHistoryBuilder.Build(samples, Now).Incidents;

        Assert.Equal([Now.AddMinutes(-20), Now.AddMinutes(-55)], incidents.Select(incident => incident.StartedAt));
    }

    [Fact]
    public void WindowStart_IsMidnightInParisEightyNineDaysBeforeToday() =>
        Assert.Equal(
            new DateTimeOffset(2026, 9, 18, 22, 0, 0, TimeSpan.Zero),
            ServiceStatusHistoryBuilder.WindowStart(Now));
}
