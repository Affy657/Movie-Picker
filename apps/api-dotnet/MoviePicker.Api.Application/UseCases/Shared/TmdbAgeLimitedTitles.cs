using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public sealed class TmdbAgeLimitedTitles : IAgeLimitedTitles
{
    private readonly ITmdbMovieSearch _tmdb;
    private readonly MoviePickerOptions _options;

    public TmdbAgeLimitedTitles(ITmdbMovieSearch tmdb, IOptions<MoviePickerOptions> options)
    {
        _tmdb = tmdb;
        _options = options.Value;
    }

    public async Task<IReadOnlyList<Movie>> LeaveOutOfTheDrawAsync(Event night, IReadOnlyList<Movie> movies, CancellationToken ct)
    {
        if (!night.LimitsAgeRating || movies.Count == 0)
            return movies;

        var enrichments = await TmdbEnrichments.LoadAsync(
            movies.Select(movie => (movie.TmdbId, movie.MediaType)), _tmdb, _options, CatalogLanguage.French, ct);
        return movies
            .Select(movie => night.ExceedsAgeLimit(enrichments.GetValueOrDefault((movie.TmdbId, movie.MediaType))?.AgeRating)
                ? movie with { ExcludedFromWheel = true }
                : movie)
            .ToList();
    }

    public async Task<bool> IsAboveTheLimitAsync(Event night, Movie movie, CancellationToken ct)
    {
        if (!night.LimitsAgeRating || movie.ExcludedFromWheel)
            return false;
        var screened = await LeaveOutOfTheDrawAsync(night, [movie], ct);
        return screened[0].ExcludedFromWheel;
    }
}
