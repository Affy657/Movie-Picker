using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.ServiceStatus;
using MoviePicker.Api.Controllers;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class ServiceStatusControllerTests
{
    private readonly ServiceStatusController _sut = new ServiceStatusController().WithContext();

    [Fact]
    public async Task GetHistory_AnswersTheHistoryAndLetsBrowsersKeepItAMinute()
    {
        var history = new ServiceStatusHistoryResponse();
        var handler = new Mock<IGetServiceStatusHistoryHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<CancellationToken>())).ReturnsAsync(history);

        var result = await _sut.GetHistory(handler.Object, CancellationToken.None);

        Assert.Same(history, Assert.IsType<OkObjectResult>(result).Value);
        Assert.Equal("public, max-age=60", _sut.Response.Headers.CacheControl.ToString());
    }
}
