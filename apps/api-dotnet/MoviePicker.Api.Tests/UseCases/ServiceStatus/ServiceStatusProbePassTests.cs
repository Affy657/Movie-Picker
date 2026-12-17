using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.ServiceStatus;
using MoviePicker.Api.Domain.ServiceStatus;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.ServiceStatus;

public sealed class ServiceStatusProbePassTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 17, 11, 0, 0, TimeSpan.Zero);

    private readonly Mock<IServiceEndpointProbe> _probe = new();
    private readonly Mock<IServiceStatusRepository> _repository = new();
    private readonly ServiceStatusProbePass _sut;

    public ServiceStatusProbePassTests()
    {
        _sut = new ServiceStatusProbePass(_probe.Object, _repository.Object, new MovableClock(Now));
    }

    private void Answers(SiteProbeResult site, ApiProbeResult api)
    {
        _probe.Setup(p => p.ProbeSiteAsync(It.IsAny<CancellationToken>())).ReturnsAsync(site);
        _probe.Setup(p => p.ProbeApiAsync(It.IsAny<CancellationToken>())).ReturnsAsync(api);
    }

    [Fact]
    public async Task RunAsync_EverythingAnswers_RecordsOneSampleAtTheCurrentTime()
    {
        Answers(new SiteProbeResult(true, "1.75.0"), new ApiProbeResult(true, true, 142));

        var result = await _sut.RunAsync();

        Assert.Equal(new ServiceStatusProbePassResult(true, true, true), result);
        _repository.Verify(
            r => r.RecordAsync(new ServiceStatusSample(Now, true, true, true, 142, "1.75.0"), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task RunAsync_ApiUnreachable_RecordsTheDatabaseAsUnknown()
    {
        Answers(new SiteProbeResult(true, null), new ApiProbeResult(false, null, null));

        var result = await _sut.RunAsync();

        Assert.Equal(new ServiceStatusProbePassResult(true, false, null), result);
        _repository.Verify(
            r => r.RecordAsync(new ServiceStatusSample(Now, true, false, null, null, null), It.IsAny<CancellationToken>()),
            Times.Once);
    }
}
