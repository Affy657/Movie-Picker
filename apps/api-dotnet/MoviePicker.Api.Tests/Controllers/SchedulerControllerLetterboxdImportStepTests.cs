using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Controllers;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class SchedulerControllerLetterboxdImportStepTests
{
    private readonly Mock<ISchedulerCallerAuthenticator> _authenticator = new();
    private readonly Mock<ILetterboxdImportStepRunner> _runner = new();
    private readonly SchedulerController _sut = new SchedulerController().WithContext();

    private Task<IActionResult> RunAsync(SchedulerCallerVerdict caller, LetterboxdStepVerdict verdict = LetterboxdStepVerdict.Settled)
    {
        _sut.Request.Headers.Authorization = "Bearer jwt";
        _authenticator
            .Setup(a => a.AuthenticateAsync(It.IsAny<SchedulerCallerCredentials>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(caller);
        _runner.Setup(r => r.RunAsync("abc", 3, It.IsAny<CancellationToken>())).ReturnsAsync(verdict);
        return _sut.RunLetterboxdImportStep(
            new LetterboxdImportStepRequest { ImportId = "abc", Step = 3 }, _authenticator.Object, _runner.Object, CancellationToken.None);
    }

    [Fact]
    public async Task RunLetterboxdImportStep_RefusedCaller_Returns401AndRunsNothing()
    {
        Assert.IsType<UnauthorizedResult>(await RunAsync(SchedulerCallerVerdict.Refused));
        _runner.Verify(r => r.RunAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task RunLetterboxdImportStep_ASettledStep_LeavesTheQueue()
    {
        var ok = Assert.IsType<OkObjectResult>(await RunAsync(SchedulerCallerVerdict.Accepted));

        Assert.Equal(new LetterboxdImportStepResult(LetterboxdStepVerdict.Settled), ok.Value);
    }

    [Fact]
    public async Task RunLetterboxdImportStep_HeldByAnotherRun_Returns503SoTheQueueTriesAgain()
    {
        var response = Assert.IsType<ObjectResult>(await RunAsync(SchedulerCallerVerdict.Accepted, LetterboxdStepVerdict.HeldByAnotherRun));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, response.StatusCode);
    }
}
