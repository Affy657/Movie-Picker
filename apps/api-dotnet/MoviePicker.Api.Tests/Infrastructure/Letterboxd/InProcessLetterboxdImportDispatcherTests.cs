using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Infrastructure.Letterboxd;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class InProcessLetterboxdImportDispatcherTests
{
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(5);

    private readonly Mock<ILetterboxdImportStepRunner> _runner = new();
    private readonly CancellationTokenSource _stopping = new();

    private InProcessLetterboxdImportDispatcher Dispatcher()
    {
        var lifetime = new Mock<IHostApplicationLifetime>();
        lifetime.SetupGet(l => l.ApplicationStopping).Returns(_stopping.Token);
        return new InProcessLetterboxdImportDispatcher(
            new ServiceCollection().AddScoped(_ => _runner.Object).BuildServiceProvider().GetRequiredService<IServiceScopeFactory>(),
            lifetime.Object,
            TimeProvider.System,
            NullLogger<InProcessLetterboxdImportDispatcher>.Instance);
    }

    [Fact]
    public async Task DispatchAsync_RunsTheStepAfterTheAnswer_EvenAfterAFailedOne()
    {
        var ran = new TaskCompletionSource();
        _runner
            .Setup(r => r.RunAsync("abc", 1, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("the base does not answer"));
        _runner
            .Setup(r => r.RunAsync("abc", 2, It.IsAny<CancellationToken>()))
            .Callback(ran.SetResult)
            .ReturnsAsync(LetterboxdStepVerdict.Settled);
        var dispatcher = Dispatcher();

        await dispatcher.DispatchAsync("abc", 1, TimeSpan.Zero);
        await dispatcher.DispatchAsync("abc", 2, TimeSpan.FromMilliseconds(5));

        await ran.Task.WaitAsync(Patience);
        _runner.Verify(r => r.RunAsync("abc", It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task DispatchAsync_TheHostStops_DropsTheDelayedStep()
    {
        await Dispatcher().DispatchAsync("abc", 1, TimeSpan.FromMilliseconds(100));
        await _stopping.CancelAsync();
        await Task.Delay(TimeSpan.FromMilliseconds(250));

        _runner.Verify(r => r.RunAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
