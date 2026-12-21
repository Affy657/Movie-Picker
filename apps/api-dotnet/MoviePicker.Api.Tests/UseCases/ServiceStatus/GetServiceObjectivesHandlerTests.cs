using Microsoft.Extensions.Caching.Memory;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.ServiceStatus;
using MoviePicker.Api.Domain.ServiceStatus;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.ServiceStatus;

public sealed class GetServiceObjectivesHandlerTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 21, 17, 0, 0, TimeSpan.Zero);

    private readonly Mock<IServiceObjectiveSource> _source = new();
    private readonly GetServiceObjectivesHandler _sut;

    public GetServiceObjectivesHandlerTests()
    {
        _sut = new GetServiceObjectivesHandler(
            _source.Object,
            new SharedCacheReadThrough(new MemoryCache(new MemoryCacheOptions()), Mock.Of<ISharedCache>(), new SingleFlight()),
            new MovableClock(Now));
    }

    private void Counts(ServiceObjectiveCounts? counts) =>
        _source
            .Setup(s => s.ReadDailyAsync(It.IsAny<DateTimeOffset>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(counts);

    private static ServiceObjectiveDay[] Window(params ServiceObjectiveDay[] lastDays) =>
        [.. Enumerable.Repeat(new ServiceObjectiveDay(0, 0), ServiceObjectiveBudget.WindowDays - lastDays.Length), .. lastDays];

    [Fact]
    public async Task HandleAsync_ReadsTheWindowThatEndsNow()
    {
        Counts(new ServiceObjectiveCounts(Window(), Window()));

        await _sut.HandleAsync();

        _source.Verify(s => s.ReadDailyAsync(Now, ServiceObjectiveBudget.WindowDays, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_ReportsBothObjectivesWithTheirGoal()
    {
        Counts(new ServiceObjectiveCounts(
            Window(new ServiceObjectiveDay(10_000, 9_990)),
            Window(new ServiceObjectiveDay(10_000, 9_800))));

        var response = await _sut.HandleAsync();

        Assert.Equal(ServiceObjectiveBudget.WindowDays, response.WindowDays);
        var availability = Assert.Single(response.Objectives, o => o.Kind == ServiceObjectiveKind.Availability);
        Assert.Equal(ServiceObjectiveBudget.AvailabilityGoal, availability.Goal);
        Assert.Null(availability.ThresholdMs);
        Assert.Equal(0.999, availability.Measured, 6);
        Assert.Equal(0.8, availability.BudgetRemaining, 6);
        Assert.Equal(ServiceObjectiveBudget.WindowDays, availability.BudgetRemainingByDay.Count);
        Assert.Null(availability.BudgetRemainingByDay[0]);
        Assert.Equal(0.8, availability.BudgetRemainingByDay[^1]!.Value, 6);
        var latency = Assert.Single(response.Objectives, o => o.Kind == ServiceObjectiveKind.Latency);
        Assert.Equal(ServiceObjectiveBudget.LatencyGoal, latency.Goal);
        Assert.Equal(ServiceObjectiveBudget.LatencyThresholdMs, latency.ThresholdMs);
        Assert.Equal(0.6, latency.BudgetRemaining, 6);
    }

    [Fact]
    public async Task HandleAsync_LeavesOutAnObjectiveWithoutAnyRequest()
    {
        Counts(new ServiceObjectiveCounts(Window(), Window(new ServiceObjectiveDay(100, 100))));

        var response = await _sut.HandleAsync();

        Assert.Equal(ServiceObjectiveKind.Latency, Assert.Single(response.Objectives).Kind);
    }

    [Fact]
    public async Task HandleAsync_AnswersWithoutObjectivesWhenTheSourceCannotBeRead()
    {
        Counts(null);

        var response = await _sut.HandleAsync();

        Assert.Empty(response.Objectives);
    }
}
