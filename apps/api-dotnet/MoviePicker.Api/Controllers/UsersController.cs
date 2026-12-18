using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.Sessions;
using MoviePicker.Api.Application.UseCases.AvatarFrames;
using MoviePicker.Api.Application.UseCases.AvatarPhotos;
using MoviePicker.Api.Application.UseCases.EventTemplates;
using MoviePicker.Api.Application.UseCases.Favorites;
using MoviePicker.Api.Application.UseCases.Follow;
using MoviePicker.Api.Application.UseCases.Popcorn;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.ProfileBanners;
using MoviePicker.Api.Application.UseCases.SearchUsers;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Application.UseCases.UserStats;
using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/users")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class UsersController : ControllerBase
{
    [HttpGet("search")]
    [EndpointSummary("Search members by name or handle")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.SearchUsersPolicy)]
    [ProducesResponseType(typeof(FollowListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Search(
        [FromQuery] string? q,
        [CurrentUserId] string userId,
        [FromServices] ISearchUsersHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(q, userId, ct);
        return Ok(result);
    }

    [HttpGet("{handle}")]
    [EndpointSummary("Get a member's public profile")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(PublicProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetPublicProfile(
        string handle,
        [FromServices] IGetPublicProfileHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var profile = await handler.HandleAsync(handle, currentUserId, ct);
        return Ok(profile);
    }

    [HttpGet("{handle}/stats")]
    [EndpointSummary("Get a member's statistics")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(UserStatsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetUserStats(
        string handle,
        [FromServices] IGetUserStatsHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var stats = await handler.HandleAsync(handle, currentUserId, ct);
        return Ok(stats);
    }

    [HttpGet("{handle}/watched-movies")]
    [EndpointSummary("List the movies a member watched")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(UserWatchedMoviesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetUserWatchedMovies(
        string handle,
        [FromQuery] int skip,
        [FromQuery] int take,
        [FromServices] IGetUserWatchedMoviesHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var result = await handler.HandleAsync(handle, currentUserId, skip, take, ct);
        return Ok(result);
    }

    [HttpGet("{handle}/proposed-movies")]
    [EndpointSummary("List the movies a member proposed")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(UserProposedMoviesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetUserProposedMovies(
        string handle,
        [FromQuery] bool winningOnly,
        [FromServices] IGetUserProposedMoviesHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var result = await handler.HandleAsync(handle, currentUserId, winningOnly, ct);
        return Ok(result);
    }

    [HttpGet("{handle}/watchlist")]
    [EndpointSummary("Get a member's watchlist")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(WatchlistResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetUserWatchlist(
        string handle,
        [FromQuery] int skip,
        [FromQuery] int? take,
        [FromServices] IGetUserWatchlistHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var result = await handler.HandleAsync(handle, currentUserId, skip, take, ct);
        return Ok(result);
    }

    [HttpGet("me/handle-availability")]
    [EndpointSummary("Check whether a handle is available")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.SearchUsersPolicy)]
    [ProducesResponseType(typeof(HandleAvailabilityResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetHandleAvailability(
        [FromQuery] string? handle,
        [FromServices] ICheckHandleAvailabilityHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, handle ?? string.Empty, ct);
        return Ok(result);
    }

    [HttpGet("me/watched-movies")]
    [EndpointSummary("List the movies the account watched")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(UserWatchedMoviesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetMyWatchedMovies(
        [FromQuery] int skip,
        [FromQuery] int take,
        [FromServices] IGetUserWatchedMoviesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleForUserAsync(userId, skip, take, ct);
        return Ok(result);
    }

    [HttpGet("me/proposed-movies")]
    [EndpointSummary("List the movies the account proposed")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(UserProposedMoviesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetMyProposedMovies(
        [FromQuery] bool winningOnly,
        [FromServices] IGetUserProposedMoviesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleForOwnerAsync(userId, winningOnly, ct);
        return Ok(result);
    }

    [HttpGet("me/night-movies")]
    [EndpointSummary("List the movies watched at the account's movie nights")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(MyNightMoviesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetMyNightMovies(
        [FromServices] IGetMyNightMoviesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpGet("me/following-watched-movies")]
    [EndpointSummary("List the movies recently watched by followed members")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(UserWatchedMoviesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetFollowingWatchedMovies(
        [FromQuery] int take,
        [FromServices] IGetFollowedWatchedMoviesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(userId, take, ct);
        return Ok(result);
    }

    [HttpGet("me/year-reviews")]
    [EndpointSummary("List the years the account has a year in review for")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(YearReviewYearsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ListMyYearReviews(
        [FromServices] IGetPersonalYearReviewHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.ListYearsAsync(userId, ct));
    }

    [HttpGet("me/year-reviews/{year:int}")]
    [EndpointSummary("Get the account's year in review")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(PersonalYearReviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetMyYearReview(
        int year,
        [FromServices] IGetPersonalYearReviewHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, year, ct));
    }

    [HttpGet("me/event-templates")]
    [EndpointSummary("List the account's movie night templates")]
    [Authorize]
    [ProducesResponseType(typeof(EventTemplateListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ListEventTemplates(
        [FromServices] IListEventTemplatesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpPost("me/event-templates")]
    [EndpointSummary("Create a movie night template")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(EventTemplateResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> CreateEventTemplate(
        [FromBody] SaveEventTemplateRequest request,
        [FromServices] ICreateEventTemplateHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Created(string.Empty, await handler.HandleAsync(userId, request, ct));
    }

    [HttpPut("me/event-templates/{templateId}")]
    [EndpointSummary("Update a movie night template")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(EventTemplateResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> UpdateEventTemplate(
        string templateId,
        [FromBody] SaveEventTemplateRequest request,
        [FromServices] IUpdateEventTemplateHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, templateId, request, ct));
    }

    [HttpDelete("me/event-templates/{templateId}")]
    [EndpointSummary("Delete a movie night template")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteEventTemplate(
        string templateId,
        [FromServices] IDeleteEventTemplateHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, templateId, ct);
        return NoContent();
    }

    [HttpGet("me/sessions")]
    [EndpointSummary("List the account's active sessions")]
    [Authorize]
    [ProducesResponseType(typeof(ActiveSessionListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> ListSessions(
        [FromServices] IListActiveSessionsHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, AuthSessionKey.Of(HttpContext), ct));
    }

    [HttpDelete("me/sessions/others")]
    [EndpointSummary("Sign out every other session")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> RevokeOtherSessions(
        [FromServices] IRevokeOtherSessionsHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, AuthSessionKey.Of(HttpContext), ct);
        return NoContent();
    }

    [HttpDelete("me/sessions/{sessionId}")]
    [EndpointSummary("Sign out a session")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RevokeSession(
        string sessionId,
        [FromServices] IRevokeSessionHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, sessionId, AuthSessionKey.Of(HttpContext), ct);
        return NoContent();
    }

    [HttpPost("me/favorites")]
    [EndpointSummary("Add a favorite movie to the profile")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(FavoriteListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> AddFavorite(
        [FromBody] AddFavoriteRequest request,
        [FromServices] IAddFavoriteHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, request, ct));
    }

    [HttpDelete("me/favorites/{tmdbId:int}")]
    [EndpointSummary("Remove a favorite movie from the profile")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(FavoriteListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RemoveFavorite(
        int tmdbId,
        [FromServices] IRemoveFavoriteHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct,
        [FromQuery] MovieMediaType mediaType = MovieMediaType.Movie)
    {
        return Ok(await handler.HandleAsync(userId, tmdbId, mediaType, ct));
    }

    [HttpGet("me/popcorn-scores")]
    [EndpointSummary("Get the account's Popcorn game scores")]
    [EnableRateLimiting(RateLimitingExtensions.PopcornScorePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(PopcornScoresResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetPopcornScores(
        [FromServices] IGetPopcornScoresHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpPost("me/popcorn-scores")]
    [EndpointSummary("Record a Popcorn game score")]
    [EnableRateLimiting(RateLimitingExtensions.PopcornScorePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(PopcornScoresResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RecordPopcornScore(
        [FromBody] RecordPopcornScoreRequest request,
        [FromServices] IRecordPopcornScoreHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, request, ct));
    }

    [HttpPut("me/avatar-photo")]
    [EndpointSummary("Upload an avatar photo")]
    [EnableRateLimiting(RateLimitingExtensions.AvatarPhotoUploadPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AvatarPhotoUploadPolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> UploadAvatarPhoto(
        [FromBody] UploadAvatarPhotoRequest request,
        [FromServices] IUploadAvatarPhotoHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, request, ct));
    }

    [HttpDelete("me/avatar-photo")]
    [EndpointSummary("Delete the avatar photo")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> DeleteAvatarPhoto(
        [FromServices] IDeleteAvatarPhotoHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpGet("me/avatar-frames")]
    [EndpointSummary("List the avatar frames and how to unlock them")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(AvatarFramesResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetAvatarFrames(
        [FromServices] IGetAvatarFramesHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpPut("me/avatar-frame")]
    [EndpointSummary("Wear an unlocked avatar frame")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> SetAvatarFrame(
        [FromBody] SetAvatarFrameRequest request,
        [FromServices] ISetAvatarFrameHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, request, ct));
    }

    [HttpDelete("me/avatar-frame")]
    [EndpointSummary("Remove the avatar frame")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RemoveAvatarFrame(
        [FromServices] IRemoveAvatarFrameHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpPut("me/banner")]
    [EndpointSummary("Set the profile banner from a movie backdrop")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> SetBanner(
        [FromBody] SetProfileBannerRequest request,
        [FromServices] ISetProfileBannerHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, request, ct));
    }

    [HttpDelete("me/banner")]
    [EndpointSummary("Remove the profile banner")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> RemoveBanner(
        [FromServices] IRemoveProfileBannerHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpPut("me/banner-photo")]
    [EndpointSummary("Upload a profile banner photo")]
    [EnableRateLimiting(RateLimitingExtensions.BannerPhotoUploadPolicy)]
    [SharedRateLimit(RateLimitingExtensions.BannerPhotoUploadPolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> UploadBannerPhoto(
        [FromBody] UploadBannerPhotoRequest request,
        [FromServices] IUploadBannerPhotoHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, request, ct));
    }

    [HttpDelete("me/banner-photo")]
    [EndpointSummary("Delete the profile banner photo")]
    [EnableRateLimiting(RateLimitingExtensions.AuthPatchProfilePolicy)]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> DeleteBannerPhoto(
        [FromServices] IDeleteBannerPhotoHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        return Ok(await handler.HandleAsync(userId, ct));
    }

    [HttpPost("{handle}/photo-reports")]
    [EndpointSummary("Report a member's photo")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.ProfilePhotoReportPolicy)]
    [SharedRateLimit(RateLimitingExtensions.ProfilePhotoReportPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> ReportPhoto(
        string handle,
        [FromBody] ReportProfilePhotoRequest request,
        [FromServices] IReportProfilePhotoHandler handler,
        [FromServices] IOptions<MoviePickerOptions> options,
        [CurrentUserId] string userId,
        CancellationToken ct)
    {
        await handler.HandleAsync(userId, handle, request, options.Value.ResolvedApiBaseUrl(), ct);
        return NoContent();
    }

    [HttpPost("{handle}/follow")]
    [EndpointSummary("Follow a member")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.FollowMutationPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Follow(
        string handle,
        [FromServices] IFollowUserHandler handler,
        [CurrentUserId] string currentUserId,
        CancellationToken ct)
    {
        await handler.HandleAsync(currentUserId, handle, ct);
        return NoContent();
    }

    [HttpDelete("{handle}/follow")]
    [EndpointSummary("Unfollow a member")]
    [Authorize]
    [EnableRateLimiting(RateLimitingExtensions.FollowMutationPolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Unfollow(
        string handle,
        [FromServices] IUnfollowUserHandler handler,
        [CurrentUserId] string currentUserId,
        CancellationToken ct)
    {
        await handler.HandleAsync(currentUserId, handle, ct);
        return NoContent();
    }

    [HttpGet("{handle}/following")]
    [EndpointSummary("List the members someone follows")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(FollowListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetFollowing(
        string handle,
        [FromServices] IGetFollowingListHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var result = await handler.HandleAsync(handle, currentUserId, ct);
        return Ok(result);
    }

    [HttpGet("{handle}/followers")]
    [EndpointSummary("List a member's followers")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.PublicProfilePolicy)]
    [ProducesResponseType(typeof(FollowListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetFollowers(
        string handle,
        [FromServices] IGetFollowersListHandler handler,
        [FromServices] ICurrentUserAccessor currentUser,
        CancellationToken ct)
    {
        var currentUserId = currentUser.GetUserId();
        var result = await handler.HandleAsync(handle, currentUserId, ct);
        return Ok(result);
    }
}
