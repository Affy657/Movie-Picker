using Microsoft.AspNetCore.Mvc;

namespace MoviePicker.Api.Infrastructure.Web;

public static class CatalogCacheControl
{
    public const string TmdbTitleData = "public, max-age=3600, stale-while-revalidate=86400";
    public const string OutsideLookup = "public, max-age=120, stale-while-revalidate=86400";
    public const string Search = "public, max-age=600";

    public static IActionResult Kept(this ControllerBase controller, object? value, string cacheControl)
    {
        controller.Response.Headers.CacheControl = cacheControl;
        return controller.Ok(value);
    }

    public static IActionResult KeptOrNotFound(this ControllerBase controller, object? value, string cacheControl) =>
        value is null ? controller.NotFound() : controller.Kept(value, cacheControl);
}
