using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Controllers;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class SchedulerControllerNotificationOutboxTests
{
    private readonly Mock<ISchedulerCallerAuthenticator> _authenticator = new();
    private readonly Mock<INotificationOutboxPass> _pass = new();
    private readonly SchedulerController _sut = new SchedulerController().WithContext();

    public SchedulerControllerNotificationOutboxTests()
    {
        _authenticator
            .Setup(a => a.AuthenticateAsync(It.IsAny<SchedulerCallerCredentials>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(SchedulerCallerVerdict.Accepted);
        _sut.Request.Headers.Authorization = "Bearer jwt";
    }

    private Task<IActionResult> Run() => _sut.RunNotificationOutbox(_authenticator.Object, _pass.Object, CancellationToken.None);

    [Fact]
    public async Task RunNotificationOutbox_RefusedCaller_Returns401AndDoesNotRunThePass()
    {
        _authenticator
            .Setup(a => a.AuthenticateAsync(It.IsAny<SchedulerCallerCredentials>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(SchedulerCallerVerdict.Refused);

        var result = await Run();

        Assert.IsType<UnauthorizedResult>(result);
        _pass.Verify(p => p.RunAsync(It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task RunNotificationOutbox_PostponedEntries_AreNotAFailure()
    {
        _pass.Setup(p => p.RunAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new NotificationOutboxPassResult(Delivered: 3, Postponed: 1, Abandoned: 0));

        var result = await Run();

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Equal(new NotificationOutboxPassResult(3, 1, 0), ok.Value);
    }

    [Fact]
    public async Task RunNotificationOutbox_AnAbandonedNotification_Returns503SoTheFailureShows()
    {
        _pass.Setup(p => p.RunAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(new NotificationOutboxPassResult(Delivered: 0, Postponed: 0, Abandoned: 1));

        var result = await Run();

        var response = Assert.IsType<ObjectResult>(result);
        Assert.Equal(StatusCodes.Status503ServiceUnavailable, response.StatusCode);
    }
}
