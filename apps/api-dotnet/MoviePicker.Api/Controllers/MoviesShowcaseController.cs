using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Application.UseCases.LetterboxdTop;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Infrastructure.Web.OpenApi;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/movies")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class MoviesShowcaseController : ControllerBase
{
    private const string PublicCacheControl = "public, max-age=300, stale-while-revalidate=3600";
    private const string IncompleteCacheControl = "public, max-age=60";

    [HttpGet("showcase")]
    [EndpointSummary("Get an Explore section: trending, now playing, provider, theme, filtered discovery")]
    [ParameterExample("section", "trending")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.MovieShowcasePolicy)]
    [SharedRateLimit(RateLimitingExtensions.MovieShowcaseFreeKeyHourlyPolicy)]
    [ProducesResponseType(typeof(MovieShowcaseListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetShowcase(
        [FromQuery, ValuesOf(typeof(MovieShowcaseSections))] string? section,
        [FromQuery] string? theme,
        [FromQuery] string? genreIds,
        [FromQuery] int? collectionId,
        [FromQuery] string? provider,
        [FromQuery] int? seedTmdbId,
        [FromQuery] MovieMediaType? seedMediaType,
        [FromQuery] int? personId,
        [FromQuery, ValuesOf(typeof(MovieShowcaseDecades))] string? decade,
        [FromQuery] bool? recent,
        [FromQuery, ValuesOf(typeof(MovieShowcaseSorts))] string? sort,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IGetMovieShowcaseHandler handler,
        CancellationToken ct)
    {
        var query = new MovieShowcaseQuery(
            section ?? MovieShowcaseSections.Trending,
            theme,
            ParseGenreIds(genreIds),
            collectionId,
            provider,
            seedTmdbId,
            seedMediaType ?? MovieMediaType.Movie,
            personId,
            interfaceLanguage)
        {
            Decade = decade,
            Recent = recent == true,
            Sort = sort,
        };
        var result = await handler.HandleAsync(query, ct);
        Response.Headers.CacheControl = PublicCacheControl;
        return Ok(result);
    }

    [HttpGet("letterboxd-top")]
    [EndpointSummary("Get the Letterboxd top 500")]
    [ParameterExample("limit", "10")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.MovieShowcasePolicy)]
    [ProducesResponseType(typeof(LetterboxdTopResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetLetterboxdTop(
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromQuery, Range(1, LetterboxdTopRanking.Size)] int? limit,
        [FromServices] IGetLetterboxdTopHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(interfaceLanguage, limit, ct);
        Response.Headers.CacheControl = result.Ready ? PublicCacheControl : IncompleteCacheControl;
        return Ok(result);
    }

    [HttpGet("letterboxd-top/ranks")]
    [EndpointSummary("Get the Letterboxd top 500 rank of given movies")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.MovieShowcasePolicy)]
    [ProducesResponseType(typeof(LetterboxdTopRanksResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetLetterboxdTopRanks(
        [FromServices] IGetLetterboxdTopHandler handler,
        CancellationToken ct)
    {
        var result = await handler.RanksAsync(ct);
        Response.Headers.CacheControl = result.Ready ? PublicCacheControl : IncompleteCacheControl;
        return Ok(result);
    }

    [HttpGet("showcase/themes")]
    [EndpointSummary("List the Explore themes")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.MovieShowcasePolicy)]
    [ProducesResponseType(typeof(MovieShowcaseThemeListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetShowcaseThemes(
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IGetMovieShowcaseThemesHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(interfaceLanguage, ct);
        Response.Headers.CacheControl = result.IsComplete ? PublicCacheControl : IncompleteCacheControl;
        return Ok(result);
    }

    [HttpGet("collections")]
    [EndpointSummary("List movie collections and sagas")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitingExtensions.MovieShowcasePolicy)]
    [ProducesResponseType(typeof(MovieCollectionListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetCollections(
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IGetMovieCollectionsHandler handler,
        CancellationToken ct)
    {
        var result = await handler.HandleAsync(interfaceLanguage, ct);
        Response.Headers.CacheControl = PublicCacheControl;
        return Ok(result);
    }

    private static List<int> ParseGenreIds(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return [];
        var ids = new List<int>();
        foreach (var part in raw.Split(','))
        {
            if (int.TryParse(part.Trim(), out var id) && id > 0)
                ids.Add(id);
        }
        return ids;
    }
}
