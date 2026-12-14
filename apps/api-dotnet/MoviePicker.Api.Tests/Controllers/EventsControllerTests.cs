using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.CloseEvent;
using MoviePicker.Api.Application.UseCases.CreateEvent;
using MoviePicker.Api.Application.UseCases.DeleteEvent;
using MoviePicker.Api.Application.UseCases.EventCalendar;
using MoviePicker.Api.Application.UseCases.EventConfiguration;
using MoviePicker.Api.Application.UseCases.EventViewTag;
using MoviePicker.Api.Application.UseCases.GetEligibleFollowsForEvent;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.InviteUser;
using MoviePicker.Api.Application.UseCases.JoinEvent;
using MoviePicker.Api.Application.UseCases.LaunchWheel;
using MoviePicker.Api.Application.UseCases.ListMyEvents;
using MoviePicker.Api.Application.UseCases.MovieRatings;
using MoviePicker.Api.Application.UseCases.RemoveParticipant;
using MoviePicker.Api.Application.UseCases.ResetWheel;
using MoviePicker.Api.Controllers;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class EventsControllerTests
{
    private static EventsController Controller(string? userId) =>
        new EventsController().WithContext(
            userId is null ? null : ControllerTestHelpers.AuthenticatedUser(userId));

    [Fact]
    public async Task Create_Authenticated_ReturnsCreatedAtAction()
    {
        var handler = new Mock<ICreateEventHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<CreateEventRequest>(), "u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new CreateEventResponse { Slug = "soiree-x" });

        var result = await Controller("u1").Create(null!, handler.Object, "u1", CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(result);
        Assert.Equal(nameof(EventsController.GetBySlug), created.ActionName);
    }

    [Fact]
    public async Task ListMine_Authenticated_ReturnsOk()
    {
        var handler = new Mock<IListMyEventsHandler>();

        var result = await Controller("u1").ListMine(handler.Object, null, null, null, null, null, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("u1", null, null, null, null, true, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ListMine_WithoutPreviews_PassesTheChoiceToTheHandler()
    {
        var handler = new Mock<IListMyEventsHandler>();

        await Controller("u1").ListMine(handler.Object, "active", null, null, null, false, "u1", CancellationToken.None);

        handler.Verify(h => h.HandleAsync("u1", "active", null, null, null, false, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetConfig_ReturnsOk()
    {
        var handler = new Mock<IGetEventConfigHandler>();

        var result = await Controller(null).GetConfig("e", handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("e", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task PatchConfig_ReturnsOk()
    {
        var handler = new Mock<IPatchEventConfigHandler>();

        var result = await Controller(null).PatchConfig("e", null!, handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task GetBySlug_ReturnsOk_StampedWithTheViewTag()
    {
        var viewTag = new Mock<IEventViewTagHandler>();
        viewTag.Setup(v => v.HandleAsync("e", CatalogLanguage.English, It.IsAny<CancellationToken>())).ReturnsAsync("W/\"tag\"");
        var handler = new Mock<IGetEventDetailHandler>();
        var controller = Controller(null);

        var result = await controller.GetBySlug("e", CatalogLanguage.English, viewTag.Object, handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        Assert.Equal("W/\"tag\"", controller.Response.Headers.ETag);
        Assert.Equal("private, no-cache", controller.Response.Headers.CacheControl);
        handler.Verify(h => h.HandleAsync("e", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Calendar_ServesTheNightAsACalendarFileThatOpensInPlace()
    {
        var handler = new Mock<IGetEventCalendarHandler>();
        handler.Setup(h => h.HandleAsync("e", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new EventCalendarFile("BEGIN:VCALENDAR\r\n", "soiree-heat.ics"));
        var controller = Controller(null);

        var result = await controller.Calendar("e", handler.Object, CancellationToken.None);

        var file = Assert.IsType<FileContentResult>(result);
        Assert.Equal("text/calendar; charset=utf-8", file.ContentType);
        Assert.Equal("BEGIN:VCALENDAR\r\n", System.Text.Encoding.UTF8.GetString(file.FileContents));
        Assert.StartsWith("inline; filename=soiree-heat.ics", controller.Response.Headers.ContentDisposition.ToString());
    }

    [Fact]
    public async Task GetBySlug_WithAMatchingIfNoneMatch_Returns304WithoutRunningTheHandler()
    {
        var viewTag = new Mock<IEventViewTagHandler>();
        viewTag.Setup(v => v.HandleAsync("e", CatalogLanguage.English, It.IsAny<CancellationToken>())).ReturnsAsync("W/\"tag\"");
        var handler = new Mock<IGetEventDetailHandler>();
        var controller = Controller(null);
        controller.Request.Headers.IfNoneMatch = "W/\"tag\"";

        var result = await controller.GetBySlug("e", CatalogLanguage.English, viewTag.Object, handler.Object, CancellationToken.None);

        var status = Assert.IsType<StatusCodeResult>(result);
        Assert.Equal(StatusCodes.Status304NotModified, status.StatusCode);
        Assert.Equal("W/\"tag\"", controller.Response.Headers.ETag);
        handler.Verify(h => h.HandleAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task GetBySlug_WithAStaleIfNoneMatch_RunsTheHandler()
    {
        var viewTag = new Mock<IEventViewTagHandler>();
        viewTag.Setup(v => v.HandleAsync("e", CatalogLanguage.English, It.IsAny<CancellationToken>())).ReturnsAsync("W/\"new\"");
        var handler = new Mock<IGetEventDetailHandler>();
        var controller = Controller(null);
        controller.Request.Headers.IfNoneMatch = "W/\"old\"";

        var result = await controller.GetBySlug("e", CatalogLanguage.English, viewTag.Object, handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        Assert.Equal("W/\"new\"", controller.Response.Headers.ETag);
        handler.Verify(h => h.HandleAsync("e", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetBySlug_WhenTheEventIsUnknownToTheTag_LetsTheHandlerAnswer()
    {
        var viewTag = new Mock<IEventViewTagHandler>();
        viewTag.Setup(v => v.HandleAsync("missing", CatalogLanguage.English, It.IsAny<CancellationToken>())).ReturnsAsync((string?)null);
        var handler = new Mock<IGetEventDetailHandler>();
        var controller = Controller(null);
        controller.Request.Headers.IfNoneMatch = "W/\"any\"";

        var result = await controller.GetBySlug("missing", CatalogLanguage.English, viewTag.Object, handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        Assert.False(controller.Response.Headers.ContainsKey("ETag"));
        handler.Verify(h => h.HandleAsync("missing", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Join_NewParticipant_ReturnsCreated()
    {
        var handler = new Mock<IJoinEventHandler>();
        handler.Setup(h => h.HandleAsync("e", It.IsAny<JoinEventRequest>(), "u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new JoinEventResult { IsNew = true });

        var result = await Controller("u1").Join("e", null!, handler.Object, "u1", CancellationToken.None);

        Assert.IsType<CreatedResult>(result);
    }

    [Fact]
    public async Task Join_ExistingParticipant_ReturnsOk()
    {
        var handler = new Mock<IJoinEventHandler>();
        handler.Setup(h => h.HandleAsync("e", It.IsAny<JoinEventRequest>(), "u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new JoinEventResult { IsNew = false });

        var result = await Controller("u1").Join("e", null!, handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task Wheel_ReturnsOk()
    {
        var handler = new Mock<ILaunchWheelHandler>();

        var result = await Controller(null).Wheel("e", new LaunchWheelRequest { ExpectedWinnerCount = 2 }, handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("e", 2, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ResetWheel_ReturnsOk()
    {
        var handler = new Mock<IResetWheelHandler>();

        var result = await Controller(null).ResetWheel("e", handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task Close_ReturnsOk()
    {
        var handler = new Mock<ICloseEventHandler>();

        var result = await Controller(null).Close("e", new CsrfGuardRequest(), handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task MarkRatingPrompted_RemembersItForTheSignedInParticipant()
    {
        var handler = new Mock<IMarkRatingPromptedHandler>();

        var result = await Controller("u1").MarkRatingPrompted("e", handler.Object, "u1", CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "e", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RemoveParticipant_ReturnsOk()
    {
        var handler = new Mock<IRemoveParticipantHandler>();

        var result = await Controller(null).RemoveParticipant("e", "p1", handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("e", "p1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetEligibleFollows_Authenticated_ReturnsOk()
    {
        var handler = new Mock<IGetEligibleFollowsForEventHandler>();

        var result = await Controller("u1").GetEligibleFollows("e", handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "e", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SendInvitation_Authenticated_ReturnsCreated()
    {
        var handler = new Mock<IInviteUserHandler>();

        var result = await Controller("u1").SendInvitation("e", null!, handler.Object, "u1", CancellationToken.None);

        Assert.IsType<CreatedResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "e", It.IsAny<InviteUserRequest>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Delete_Authenticated_ReturnsOk()
    {
        var handler = new Mock<IDeleteEventHandler>();

        var result = await Controller("u1").Delete("e", handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "e", It.IsAny<CancellationToken>()), Times.Once);
    }
}
