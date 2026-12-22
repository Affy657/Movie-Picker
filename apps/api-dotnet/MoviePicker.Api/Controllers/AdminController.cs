using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/admin")]
[Authorize(Policy = AuthPolicies.Admin)]
[ProducesResponseType(StatusCodes.Status403Forbidden)]
[ProducesResponseType(StatusCodes.Status404NotFound)]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class AdminController : ControllerBase
{
    private const string ObjectIdRoute = "{id:regex(^[[0-9a-f]]{{24}}$)}";

    [HttpGet("session")]
    [EndpointSummary("Describe the administrator's console session")]
    [SharedRateLimit(RateLimitingExtensions.AdminReadPolicy)]
    [ProducesResponseType(typeof(AdminSessionResponse), StatusCodes.Status200OK)]
    public IActionResult Session([FromServices] TimeProvider clock) =>
        Ok(new AdminSessionResponse
        {
            AuthMethod = SessionAuthMethod.MethodOf(User) ?? string.Empty,
            WritableUntil = RecentAuthentication.RecentUntil(User, clock.GetUtcNow())
        });

    [HttpGet("usage")]
    [EndpointSummary("Read the usage figures of the last days")]
    [SharedRateLimit(RateLimitingExtensions.AdminReadPolicy)]
    [ProducesResponseType(typeof(AdminUsageResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Usage(
        [FromServices] IGetAdminUsageHandler handler,
        [FromQuery, Range(1, AdminUsagePeriod.MaxDays)] int days = AdminUsagePeriod.DefaultDays,
        CancellationToken ct = default) =>
        Ok(await handler.HandleAsync(days, ct));

    [HttpGet("audit")]
    [EndpointSummary("Read the administration journal, newest first, with the state of its chain")]
    [SharedRateLimit(RateLimitingExtensions.AdminReadPolicy)]
    [ProducesResponseType(typeof(AdminAuditPageResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Audit(
        [FromServices] IListAdminAuditHandler handler,
        [FromQuery, Range(1, long.MaxValue)] long? before = null,
        [FromQuery, Range(1, ListAdminAuditHandler.MaxLimit)] int limit = ListAdminAuditHandler.DefaultLimit,
        CancellationToken ct = default) =>
        Ok(await handler.HandleAsync(before, limit, ct));

    [HttpPost("accounts/search")]
    [AdminReadThroughPost]
    [EndpointSummary("Search the accounts, newest or last seen first, with their e-mail masked")]
    [EnableRateLimiting(RateLimitingExtensions.AdminReadPolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminReadPolicy)]
    [ProducesResponseType(typeof(AdminAccountsPageResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> SearchAccounts(
        [FromBody] AdminAccountsSearchRequest request,
        [FromServices] IListAdminAccountsHandler handler,
        CancellationToken ct = default) =>
        Ok(await handler.HandleAsync(
            new AdminAccountsFilter(request.Kind, request.CreatedWithin, request.Sort, request.Q, request.Cursor, request.Limit),
            ct));

    [HttpGet("reports")]
    [EndpointSummary("List the open photo reports whose photo is still shown, last reported first")]
    [SharedRateLimit(RateLimitingExtensions.AdminReadPolicy)]
    [ProducesResponseType(typeof(AdminPhotoReportsResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> PhotoReports([FromServices] IListPhotoReportsHandler handler, CancellationToken ct = default) =>
        Ok(await handler.HandleAsync(ct));

    [HttpPost("reports/" + ObjectIdRoute + "/remove")]
    [AdminWrite]
    [EndpointSummary("Take down a reported photo under a rule, then tell its owner and its reporters")]
    [EnableRateLimiting(RateLimitingExtensions.AdminWritePolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminWritePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> RemoveReportedPhoto(
        string id,
        [FromBody] AdminRemovePhotoRequest request,
        [FromServices] IRemoveReportedPhotoHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct = default)
    {
        await handler.HandleAsync(userId, id, request, ct);
        return NoContent();
    }

    [HttpPost("reports/" + ObjectIdRoute + "/dismiss")]
    [AdminWrite]
    [EndpointSummary("Keep a reported photo online, then tell its reporters")]
    [EnableRateLimiting(RateLimitingExtensions.AdminWritePolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminWritePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DismissPhotoReport(
        string id,
        [FromBody] AdminDismissPhotoReportRequest request,
        [FromServices] IDismissPhotoReportHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct = default)
    {
        await handler.HandleAsync(userId, id, request, ct);
        return NoContent();
    }

    [HttpGet("notifications/failed")]
    [EndpointSummary("List the movie night notifications given up on after their last attempt, last failed first")]
    [SharedRateLimit(RateLimitingExtensions.AdminReadPolicy)]
    [ProducesResponseType(typeof(AdminFailedNotificationsResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> FailedNotifications(
        [FromServices] IListFailedNotificationsHandler handler,
        CancellationToken ct = default) =>
        Ok(await handler.HandleAsync(ct));

    [HttpPost("notifications/" + ObjectIdRoute + "/resend")]
    [AdminWrite]
    [EndpointSummary("Send a failed notification again to the recipients it has not reached yet")]
    [EnableRateLimiting(RateLimitingExtensions.AdminWritePolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminWritePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ResendFailedNotification(
        string id,
        [FromBody] AdminNotificationDecisionRequest request,
        [FromServices] IResendFailedNotificationHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct = default)
    {
        await handler.HandleAsync(userId, id, request, ct);
        return NoContent();
    }

    [HttpPost("notifications/" + ObjectIdRoute + "/dismiss")]
    [AdminWrite]
    [EndpointSummary("Drop a failed notification for good")]
    [EnableRateLimiting(RateLimitingExtensions.AdminWritePolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminWritePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> DismissFailedNotification(
        string id,
        [FromBody] AdminNotificationDecisionRequest request,
        [FromServices] IDismissFailedNotificationHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct = default)
    {
        await handler.HandleAsync(userId, id, request, ct);
        return NoContent();
    }

    [HttpPost("accounts/" + ObjectIdRoute + "/suspend")]
    [AdminWrite]
    [EndpointSummary("Suspend an account under a rule: its sessions and assistant access end and signing in is refused")]
    [EnableRateLimiting(RateLimitingExtensions.AdminWritePolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminWritePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SuspendAccount(
        string id,
        [FromBody] AdminSuspendAccountRequest request,
        [FromServices] ISuspendAccountHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct = default)
    {
        await handler.HandleAsync(userId, id, request, ct);
        return NoContent();
    }

    [HttpPost("accounts/" + ObjectIdRoute + "/reactivate")]
    [AdminWrite]
    [EndpointSummary("Lift the suspension of an account")]
    [EnableRateLimiting(RateLimitingExtensions.AdminWritePolicy)]
    [SharedRateLimit(RateLimitingExtensions.AdminWritePolicy)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> ReactivateAccount(
        string id,
        [FromBody] AdminReactivateAccountRequest request,
        [FromServices] IReactivateAccountHandler handler,
        [CurrentUserId] string userId,
        CancellationToken ct = default)
    {
        await handler.HandleAsync(userId, id, request, ct);
        return NoContent();
    }
}
