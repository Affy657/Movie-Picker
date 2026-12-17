using System.Globalization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/events")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class NightWatchersController : ControllerBase
{
    private const string MoviePrefix = "movie-";
    private const string TvPrefix = "tv-";

    [HttpGet("{slug}/watchers")]
    [EndpointSummary("List the participants of a movie night who have already seen some titles")]
    [EnableRateLimiting(RateLimitingExtensions.WatchedReadPolicy)]
    [ProducesResponseType(typeof(NightWatchersResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Get(
        string slug,
        [FromQuery(Name = "title")] string[]? titles,
        [FromServices] IGetNightWatchersHandler handler,
        CancellationToken ct)
    {
        var asked = (titles ?? []).Select(ParseTitle).OfType<MovieListTitle>().ToList();
        return Ok(await handler.HandleAsync(slug, asked, ct));
    }

    private static MovieListTitle? ParseTitle(string key)
    {
        if (key.StartsWith(MoviePrefix, StringComparison.Ordinal))
            return TitleOf(key[MoviePrefix.Length..], MovieMediaType.Movie);
        if (key.StartsWith(TvPrefix, StringComparison.Ordinal))
            return TitleOf(key[TvPrefix.Length..], MovieMediaType.Tv);
        return null;
    }

    private static MovieListTitle? TitleOf(string id, MovieMediaType mediaType) =>
        int.TryParse(id, NumberStyles.None, CultureInfo.InvariantCulture, out var tmdbId) && tmdbId > 0
            ? new MovieListTitle(tmdbId, mediaType)
            : null;
}
