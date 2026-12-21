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
}
