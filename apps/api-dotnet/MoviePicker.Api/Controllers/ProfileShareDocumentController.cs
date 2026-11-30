using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.UseCases.ProfileShare;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[ApiExplorerSettings(IgnoreApi = true)]
[Route("")]
public sealed class ProfileShareDocumentController : ControllerBase
{
    [HttpGet("u/{slug}")]
    [HttpGet("u/{slug}/{section}")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.ProfileDocumentPolicy)]
    [SharedRateLimit(RateLimitingExtensions.ProfileDocumentCeilingPolicy)]
    [SharedRateLimit(RateLimitingExtensions.ProfileDocumentPolicy)]
    [Produces("text/html")]
    public async Task<IActionResult> GetProfile(
        string slug,
        string? section,
        [FromServices] IGetProfileShareDocumentHandler handler,
        [FromServices] IOptions<MoviePickerOptions> options,
        CancellationToken ct)
    {
        var apiBase = options.Value.ResolvedApiBaseUrl();
        return this.ShareDocument(section is null
            ? await handler.HandleAsync(slug, apiBase, ct)
            : await handler.HandleSectionAsync(slug, section, apiBase, ct));
    }
}
