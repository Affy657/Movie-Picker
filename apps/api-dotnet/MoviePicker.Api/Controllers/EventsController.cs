using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.AnnounceWheelWinner;
using MoviePicker.Api.Application.UseCases.CloseEvent;
using MoviePicker.Api.Application.UseCases.CreateEvent;
using MoviePicker.Api.Application.UseCases.DeleteEvent;
using MoviePicker.Api.Application.UseCases.EventCalendar;
using MoviePicker.Api.Application.UseCases.EventCoHosts;
using MoviePicker.Api.Application.UseCases.EventConfiguration;
using MoviePicker.Api.Application.UseCases.EventViewTag;
using MoviePicker.Api.Application.UseCases.GetEligibleFollowsForEvent;
using MoviePicker.Api.Application.UseCases.GetEventDetail;
using MoviePicker.Api.Application.UseCases.GuestAccess;
using MoviePicker.Api.Application.UseCases.InviteUser;
using MoviePicker.Api.Application.UseCases.JoinEvent;
using MoviePicker.Api.Application.UseCases.LaunchWheel;
using MoviePicker.Api.Application.UseCases.ListMyEvents;
using MoviePicker.Api.Application.UseCases.MovieRatings;
using MoviePicker.Api.Application.UseCases.RemoveParticipant;
using MoviePicker.Api.Application.UseCases.RemoveWinner;
using MoviePicker.Api.Application.UseCases.ResetWheel;
using MoviePicker.Api.Application.UseCases.SetManualWinner;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/events")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class EventsController : ControllerBase
{
    private const string LimitsCacheControl = "public, max-age=3600";
    private const string CalendarContentType = "text/calendar; charset=utf-8";

    [HttpPost]
    [EndpointSummary("Create a movie night")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.CreateEventPolicy)]
    [SharedRateLimit(RateLimitingExtensions.CreateEventPolicy)]
    [ProducesResponseType(typeof(CreateEventResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Create(
        [FromBody] CreateEventRequest request,
        [FromServices] ICreateEventHandler handler,
        [CurrentUserId] string creatorUserId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(request, creatorUserId, ct);
        return CreatedAtAction(nameof(GetBySlug), new { slug = result.Slug }, result);
    }

    [HttpGet("mine")]
    [EndpointSummary("List the movie nights the account hosts or joined")]
    [Authorize]
    [ProducesResponseType(typeof(MyEventsListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ListMine(
        [FromServices] IListMyEventsHandler handler,
        [FromQuery] string? scope,
        [FromQuery] int? limit,
        [FromQuery] int? offset,
        [FromQuery] string? q,
        [FromQuery] bool? previews,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, scope, limit, offset, q, previews ?? true, ct);
        return Ok(result);
    }

    [HttpGet("limits")]
    [EndpointSummary("Get the limits that apply when creating a movie night")]
    [ProducesResponseType(typeof(EventLimitsResponse), StatusCodes.Status200OK)]
    public IActionResult GetLimits()
    {
        Response.Headers.CacheControl = LimitsCacheControl;
        return Ok(EventLimitsResponse.Current);
    }

    [HttpGet("{slug}/config")]
    [EndpointSummary("Get the settings of a movie night")]
    [ProducesResponseType(typeof(EventConfigResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetConfig(
        string slug,
        [FromServices] IGetEventConfigHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, ct);
        return Ok(result);
    }

    [HttpPatch("{slug}/config")]
    [EndpointSummary("Update the settings of a movie night (host)")]
    [EnableRateLimiting(RateLimitingExtensions.PatchEventConfigPolicy)]
    [ProducesResponseType(typeof(EventConfigResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> PatchConfig(
        string slug,
        [FromBody] PatchEventConfigRequest request,
        [FromServices] IPatchEventConfigHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, request, ct);
        return Ok(result);
    }

    [HttpGet("slug/{slug}")]
    [EndpointSummary("Get a movie night by its slug")]
    [EnableRateLimiting(RateLimitingExtensions.EventViewPollPolicy)]
    [ProducesResponseType(typeof(EventDetailResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetBySlug(
        string slug,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IEventViewTagHandler viewTag,
        [FromServices] IGetEventDetailHandler handler,
        CancellationToken ct)
    {
        var entityTag = await viewTag.HandleAsync(slug, interfaceLanguage, ct);
        ConditionalGet.Stamp(Response, entityTag);
        if (ConditionalGet.IsNotModified(Request, entityTag))
            return StatusCode(StatusCodes.Status304NotModified);

        var result = await handler.HandleAsync(slug, ct);
        return Ok(result);
    }

    [HttpGet("{slug}/calendar.ics")]
    [EndpointSummary("Download a movie night as an iCalendar file")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.InvitationDocumentPolicy)]
    [Produces(CalendarContentType)]
    [ProducesResponseType(typeof(string), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Calendar(
        string slug,
        [FromServices] IGetEventCalendarHandler handler,
        CancellationToken ct)
    {
        var calendar = await handler.HandleAsync(slug, ct);
        var disposition = new Microsoft.Net.Http.Headers.ContentDispositionHeaderValue("inline");
        disposition.SetHttpFileName(calendar.FileName);
        Response.Headers.ContentDisposition = disposition.ToString();
        return File(System.Text.Encoding.UTF8.GetBytes(calendar.Content), CalendarContentType);
    }

    [HttpPost("{slug}/guest-join")]
    [EndpointSummary("Join a movie night without an account")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.GuestJoinPolicy)]
    [SharedRateLimit(RateLimitingExtensions.GuestJoinPolicy)]
    [SharedRateLimit(RateLimitingExtensions.GuestJoinHourlyPolicy)]
    [ProducesResponseType(typeof(GuestJoinResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> JoinAsGuest(
        string slug,
        [FromBody] JoinEventRequest request,
        [FromServices] IJoinAsGuestHandler handler,
        [FromServices] TimeProvider clock,
        CancellationToken ct)
    {
        if (User.Identity?.IsAuthenticated == true)
            throw Errors.AlreadySignedIn();
        var result = await handler.HandleAsync(slug, request, ct);
        await CookieSignIn.SignInGuestAsync(HttpContext, result.UserId, result.DisplayName, clock);
        return Created(string.Empty, new GuestJoinResponse
        {
            Participant = result.Join.Participant,
            IsNew = result.Join.IsNew,
            ReturnToken = result.ReturnToken
        });
    }

    [HttpPost("{slug}/join")]
    [EndpointSummary("Join a movie night")]
    [Authorize(Policy = AuthPolicies.MemberOrGuest)]
    [EnableRateLimiting(RateLimitingExtensions.JoinEventPolicy)]
    [ProducesResponseType(typeof(JoinEventResult), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(JoinEventResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Join(
        string slug,
        [FromBody] JoinEventRequest request,
        [FromServices] IJoinEventHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, request, userId, ct);

        if (result.IsNew)
            return Created(string.Empty, result);

        return Ok(result);
    }

    [HttpPost("{slug}/wheel")]
    [EndpointSummary("Spin the wheel among the proposed movies (host)")]
    [EnableRateLimiting(RateLimitingExtensions.HostActionPolicy)]
    [ProducesResponseType(typeof(WheelResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status415UnsupportedMediaType)]
    public async Task<IActionResult> Wheel(
        string slug,
        [FromBody] LaunchWheelRequest request,
        [FromServices] ILaunchWheelHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, request.ExpectedWinnerCount, ct);
        return Ok(result);
    }

    [HttpPost("{slug}/wheel/announce")]
    [EndpointSummary("Announce the wheel result to the participants (host)")]
    [EnableRateLimiting(RateLimitingExtensions.HostActionPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status415UnsupportedMediaType)]
    public async Task<IActionResult> AnnounceWheelWinner(
        string slug,
        [FromBody] CsrfGuardRequest _,
        [FromServices] IAnnounceWheelWinnerHandler handler,
        CancellationToken ct)
    {
        await handler.HandleAsync(slug, ct);
        return NoContent();
    }

    [HttpPost("{slug}/winner")]
    [EndpointSummary("Pick the winning movie by hand (host)")]
    [EnableRateLimiting(RateLimitingExtensions.HostActionPolicy)]
    [ProducesResponseType(typeof(WheelResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status415UnsupportedMediaType)]
    public async Task<IActionResult> SetManualWinner(
        string slug,
        [FromBody] SetManualWinnerRequest request,
        [FromServices] ISetManualWinnerHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, request, ct);
        return Ok(result);
    }

    [HttpDelete("{slug}/winners/{movieId}")]
    [EndpointSummary("Remove a winning movie (host)")]
    [EnableRateLimiting(RateLimitingExtensions.HostActionPolicy)]
    [ProducesResponseType(typeof(ResetWheelResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> RemoveWinner(
        string slug,
        string movieId,
        [FromServices] IRemoveWinnerHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, movieId, ct);
        return Ok(result);
    }

    [HttpDelete("{slug}/wheel")]
    [EndpointSummary("Reset the wheel (host)")]
    [EnableRateLimiting(RateLimitingExtensions.HostActionPolicy)]
    [ProducesResponseType(typeof(ResetWheelResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ResetWheel(
        string slug,
        [FromServices] IResetWheelHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, ct);
        return Ok(result);
    }

    [HttpPost("{slug}/close")]
    [EndpointSummary("Close a movie night (host)")]
    [EnableRateLimiting(RateLimitingExtensions.HostActionPolicy)]
    [ProducesResponseType(typeof(CloseEventResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status415UnsupportedMediaType)]
    public async Task<IActionResult> Close(
        string slug,
        [FromBody] CsrfGuardRequest _,
        [FromServices] ICloseEventHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, ct);
        return Ok(result);
    }

    [HttpPut("{slug}/rating-prompt")]
    [EndpointSummary("Record that the rating prompt was shown")]
    [Authorize(Policy = AuthPolicies.MemberOrGuest)]
    [EnableRateLimiting(RateLimitingExtensions.RatingMutationPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> MarkRatingPrompted(
        string slug,
        [FromServices] IMarkRatingPromptedHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, slug, ct);
        return NoContent();
    }

    [HttpDelete("{slug}/participants/{participantId}")]
    [EndpointSummary("Remove a participant from a movie night (host, or the participant themselves)")]
    [EnableRateLimiting(RateLimitingExtensions.RemoveParticipantPolicy)]
    [ProducesResponseType(typeof(RemoveParticipantResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RemoveParticipant(
        string slug,
        string participantId,
        [FromServices] IRemoveParticipantHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(slug, participantId, ct);
        return Ok(result);
    }

    [HttpDelete("{slug}/removed-people/{userId}")]
    [EndpointSummary("Let a removed person join again (host)")]
    [EnableRateLimiting(RateLimitingExtensions.RemoveParticipantPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> LetBackIn(
        string slug,
        string userId,
        [FromServices] ILetBackInHandler handler,
        CancellationToken ct)
    {
        await handler.HandleAsync(slug, userId, ct);
        return NoContent();
    }

    [HttpPut("{slug}/co-hosts/{participantId}")]
    [EndpointSummary("Make a participant co-host (host)")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.RemoveParticipantPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> NameCoHost(
        string slug,
        string participantId,
        [FromServices] ISetEventCoHostHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, slug, participantId, coHost: true, ct);
        return NoContent();
    }

    [HttpDelete("{slug}/co-hosts/{participantId}")]
    [EndpointSummary("Withdraw a co-host role (host)")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.RemoveParticipantPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> WithdrawCoHost(
        string slug,
        string participantId,
        [FromServices] ISetEventCoHostHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, slug, participantId, coHost: false, ct);
        return NoContent();
    }

    [HttpGet("{slug}/invitations/eligible-follows")]
    [EndpointSummary("List the followed members who can be invited")]
    [Authorize]
    [ProducesResponseType(typeof(EligibleFollowsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetEligibleFollows(
        string slug,
        [FromServices] IGetEligibleFollowsForEventHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, slug, ct);
        return Ok(result);
    }

    [HttpPost("{slug}/invitations")]
    [EndpointSummary("Invite followed members to a movie night")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.InviteUserPolicy)]
    [ProducesResponseType(typeof(InviteUserResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> SendInvitation(
        string slug,
        [FromBody] InviteUserRequest request,
        [FromServices] IInviteUserHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, slug, request, ct);
        return Created(string.Empty, result);
    }

    [HttpDelete("{slug}")]
    [EndpointSummary("Delete a movie night (host)")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.DeleteEventPolicy)]
    [ProducesResponseType(typeof(DeleteEventResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Delete(
        string slug,
        [FromServices] IDeleteEventHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, slug, ct);
        return Ok(result);
    }
}
