using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.People;

public interface IGetPersonCreditsHandler
{
    Task<PersonCreditsResponse?> HandleAsync(int personId, CatalogLanguage language, CancellationToken ct = default);
}

public sealed class GetPersonCreditsHandler : IGetPersonCreditsHandler
{
    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(1);

    private readonly ITmdbMovieSearch _tmdb;
    private readonly SharedCacheReadThrough _cache;

    public GetPersonCreditsHandler(ITmdbMovieSearch tmdb, SharedCacheReadThrough cache)
    {
        _tmdb = tmdb;
        _cache = cache;
    }

    public async Task<PersonCreditsResponse?> HandleAsync(int personId, CatalogLanguage language, CancellationToken ct = default)
    {
        var cached = await _cache.GetOrLoadAsync(
            $"person-credits-v1:{language.TmdbCode()}:{personId}",
            KeptFor,
            token => LoadAsync(personId, language, token),
            ct: ct).ConfigureAwait(false);
        return cached.Credits;
    }

    private async Task<CachedPersonCredits> LoadAsync(int personId, CatalogLanguage language, CancellationToken ct)
    {
        TmdbPersonCredits? found;
        try
        {
            found = await _tmdb.GetPersonCreditsAsync(personId, language, ct).ConfigureAwait(false);
        }
        catch (HttpRequestException)
        {
            throw Errors.SearchUnavailable();
        }

        return new CachedPersonCredits
        {
            Credits = found is null
                ? null
                : new PersonCreditsResponse
                {
                    Person = PersonResponse.From(found.Person),
                    Credits = [.. found.Credits.Select(ToItem)]
                }
        };
    }

    private static MovieSearchItemResponse ToItem(TmdbSearchItem credit) => new()
    {
        Id = credit.Id,
        MediaType = credit.MediaType,
        Title = credit.Title,
        Year = credit.Year,
        PosterPath = credit.PosterPath,
        VoteAverage = credit.VoteAverage,
        GenreIds = credit.GenreIds ?? []
    };
}
