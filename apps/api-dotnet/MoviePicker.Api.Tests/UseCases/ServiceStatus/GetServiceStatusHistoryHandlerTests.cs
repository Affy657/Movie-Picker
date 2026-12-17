using Microsoft.Extensions.Caching.Memory;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.ServiceStatus;
using MoviePicker.Api.Domain.ServiceStatus;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.ServiceStatus;

public sealed class GetServiceStatusHistoryHandlerTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 17, 11, 0, 0, TimeSpan.Zero);

    private readonly Mock<IServiceStatusRepository> _repository = new();
    private readonly MovableClock _clock = new(Now);
    private readonly GetServiceStatusHistoryHandler _sut;

    public GetServiceStatusHistoryHandlerTests()
    {
        _sut = new GetServiceStatusHistoryHandler(
            _repository.Object,
            new SharedCacheReadThrough(new MemoryCache(new MemoryCacheOptions()), Mock.Of<ISharedCache>(), new SingleFlight()),
            _clock);
    }

    private void Samples(params ServiceStatusSample[] samples) =>
        _repository
            .Setup(r => r.ListSinceAsync(It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(samples);

    [Fact]
    public async Task HandleAsync_ReadsTheSamplesOfTheNinetyDayWindow()
    {
        Samples();

        await _sut.HandleAsync();

        _repository.Verify(
            r => r.ListSinceAsync(ServiceStatusHistoryBuilder.WindowStart(Now), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_MapsDaysAndIncidents()
    {
        Samples(
            new ServiceStatusSample(Now.AddMinutes(-15), true, true, true, 120, "1.75.0"),
            new ServiceStatusSample(Now.AddMinutes(-10), true, true, false, 130, "1.75.0"),
            new ServiceStatusSample(Now.AddMinutes(-5), true, true, false, 140, "1.75.0"),
            new ServiceStatusSample(Now, true, true, true, 150, "1.75.0"));

        var response = await _sut.HandleAsync();

        Assert.Equal(ServiceStatusHistoryBuilder.DayCount, response.Days.Count);
        var today = response.Days[^1];
        Assert.Equal(new DateOnly(2026, 12, 17), today.Date);
        Assert.Equal(20, today.Database.MeasuredMinutes);
        Assert.Equal(10, today.Database.DownMinutes);
        Assert.Equal(135, today.MedianLatencyMs);
        Assert.Equal(["1.75.0"], today.Versions);
        var incident = Assert.Single(response.Incidents);
        Assert.Equal(ServiceComponent.Database, incident.Component);
        Assert.Equal(Now.AddMinutes(-10), incident.StartedAt);
        Assert.Equal(Now, incident.EndedAt);
        Assert.Equal(10, incident.DurationMinutes);
        Assert.Equal("1.75.0", incident.Version);
    }

    [Fact]
    public async Task HandleAsync_CalledAgainWithinAMinute_ServesTheSameHistoryWithoutReadingAgain()
    {
        Samples();

        await _sut.HandleAsync();
        _clock.Advance(TimeSpan.FromSeconds(30));
        await _sut.HandleAsync();

        _repository.Verify(
            r => r.ListSinceAsync(It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }
}
