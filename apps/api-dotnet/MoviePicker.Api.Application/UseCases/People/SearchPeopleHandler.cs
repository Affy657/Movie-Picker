using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.People;

public interface ISearchPeopleHandler
{
    Task<PeopleSearchResponse> HandleAsync(string? query, CatalogLanguage language, CancellationToken ct = default);
}

public sealed class SearchPeopleHandler : ISearchPeopleHandler
{
    private readonly ITmdbMovieSearch _tmdb;

    public SearchPeopleHandler(ITmdbMovieSearch tmdb) => _tmdb = tmdb;

    public async Task<PeopleSearchResponse> HandleAsync(string? query, CatalogLanguage language, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(query))
            return new PeopleSearchResponse();

        try
        {
            var people = await _tmdb.SearchPeopleAsync(query, language, ct).ConfigureAwait(false);
            return new PeopleSearchResponse { People = [.. people.Select(PersonResponse.From)] };
        }
        catch (HttpRequestException)
        {
            throw Errors.SearchUnavailable();
        }
    }
}
