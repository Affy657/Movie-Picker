using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.People;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Infrastructure.Web.OpenApi;

namespace MoviePicker.Api.Controllers;

[ApiController]
[Route(ApiRoutePrefix.V1 + "/people")]
[ProducesResponseType(StatusCodes.Status500InternalServerError)]
public sealed class PeopleController : ControllerBase
{
    [HttpGet("search")]
    [EndpointSummary("Search people: actors, directors, crew")]
    [ParameterExample("q", "villeneuve")]
    [EnableRateLimiting(RateLimitingExtensions.SearchMoviesPolicy)]
    [ProducesResponseType(typeof(PeopleSearchResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Search(
        [FromQuery] string? q,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] ISearchPeopleHandler handler,
        CancellationToken ct) =>
        Ok(await handler.HandleAsync(q, interfaceLanguage, ct));

    [HttpGet("{personId:int:min(1)}/credits")]
    [EndpointSummary("Get a person's filmography")]
    [ParameterExample("personId", "137427")]
    [EnableRateLimiting(RateLimitingExtensions.MovieDetailsPolicy)]
    [ProducesResponseType(typeof(PersonCreditsResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> GetFilmography(
        int personId,
        [RequestLanguage] CatalogLanguage interfaceLanguage,
        [FromServices] IGetPersonCreditsHandler handler,
        CancellationToken ct)
    {
        var credits = await handler.HandleAsync(personId, interfaceLanguage, ct);
        return this.KeptOrNotFound(credits, CatalogCacheControl.TmdbTitleData);
    }
}
