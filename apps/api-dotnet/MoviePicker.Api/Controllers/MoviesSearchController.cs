using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieDetails;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.ProfileBanners;
using MoviePicker.Api.Application.UseCases.SearchMovies;
using MoviePicker.Api.Application.UseCases.StreamingLinks;
using MoviePicker.Api.Application.UseCases.TriggerWarnings;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Infrastructure.Web.OpenApi;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/movies")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class MoviesSearchController : ControllerBase
{
    [HttpGet("search")]
    [EndpointSummary("Search movies and series by title and filters")]
    [ParameterExample("q", "dune")]
    [EnableRateLimiting(RateLimitingExtensions.SearchMoviesPolicy)]
    [ProducesResponseType(typeof(MovieSearchListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Search(
        [FromQuery] string? q,
        [FromQuery] string? eventSlug,
        [FromQuery] string? genreIds,
        [FromQuery] int? yearFrom,
        [FromQuery] int? yearTo,
        [FromQuery] double? voteMin,
        [FromQuery] string? language,
        [FromQuery] int? runtimeMin,
        [FromQuery] int? runtimeMax,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] ISearchMoviesHandler handler,
        CancellationToken ct,
        [FromQuery] bool includeSeries = false)
    {
        var parsedGenreIds = ParseGenreIds(genreIds);
        MovieSearchFilters? filters = null;
        if (parsedGenreIds.Count > 0 || yearFrom.HasValue || yearTo.HasValue || voteMin.HasValue
            || !string.IsNullOrWhiteSpace(language) || runtimeMin.HasValue || runtimeMax.HasValue)
            filters = new MovieSearchFilters(
                parsedGenreIds, yearFrom, yearTo, voteMin, language?.Trim().ToLowerInvariant(), runtimeMin, runtimeMax);

        var results = await handler.HandleAsync(q ?? string.Empty, eventSlug, interfaceLanguage, filters, includeSeries, ct);
        return this.Kept(results, CatalogCacheControl.Search);
    }

    private static List<int> ParseGenreIds(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return [];
        var ids = new List<int>();
        foreach (var part in raw.Split(','))
        {
            if (int.TryParse(part.Trim(), out var id) && id > 0)
                ids.Add(id);
        }
        return ids;
    }

    [HttpGet("tmdb/{tmdbId:int}/details")]
    [EndpointSummary("Get the full details of a movie or series")]
    [ParameterExample("tmdbId", "438631")]
    [ParameterExample("mediaType", "movie")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(MovieDetailsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetDetails(
        int tmdbId,
        [FromQuery] MovieMediaType mediaType,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IGetMovieDetailsHandler handler,
        CancellationToken ct)
    {
        var details = await handler.HandleAsync(tmdbId, mediaType, interfaceLanguage, ct);
        return this.KeptOrNotFound(details, CatalogCacheControl.TmdbTitleData);
    }

    [HttpGet("tmdb/{tmdbId:int}/backdrops")]
    [EndpointSummary("List the backdrop images of a movie")]
    [ParameterExample("tmdbId", "438631")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(MovieBackdropsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetBackdrops(
        int tmdbId,
        [FromServices] IGetMovieBackdropsHandler handler,
        CancellationToken ct)
    {
        var backdrops = await handler.HandleAsync(tmdbId, ct);
        return this.KeptOrNotFound(backdrops, CatalogCacheControl.TmdbTitleData);
    }

    [HttpGet("tmdb/{tmdbId:int:min(1)}/trigger-warnings")]
    [EndpointSummary("Get the content warnings of a movie")]
    [ParameterExample("tmdbId", "438631")]
    [ParameterExample("mediaType", "movie")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(TriggerWarningsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetTriggerWarnings(
        int tmdbId,
        [FromQuery] MovieMediaType mediaType,
        [FromServices] IGetTriggerWarningsHandler handler,
        CancellationToken ct) =>
        this.Kept(await handler.HandleAsync(tmdbId, mediaType, ct), CatalogCacheControl.OutsideLookup);

    [HttpGet("tmdb/{tmdbId:int:min(1)}/streaming-links")]
    [EndpointSummary("Get direct links to a movie on its streaming platforms")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(StreamingLinksResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetStreamingLinks(
        int tmdbId,
        [FromQuery] MovieMediaType mediaType,
        [FromServices] IGetStreamingLinksHandler handler,
        CancellationToken ct) =>
        this.Kept(await handler.HandleAsync(tmdbId, mediaType, ct), CatalogCacheControl.OutsideLookup);

    [HttpGet("tmdb/{tmdbId:int:min(1)}/letterboxd-rating")]
    [EndpointSummary("Get the average Letterboxd rating of a movie")]
    [ParameterExample("tmdbId", "438631")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(LetterboxdRatingResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetLetterboxdRating(
        int tmdbId,
        [FromServices] IGetLetterboxdRatingHandler handler,
        CancellationToken ct) =>
        this.Kept(await handler.HandleAsync(tmdbId, ct), CatalogCacheControl.OutsideLookup);
}
