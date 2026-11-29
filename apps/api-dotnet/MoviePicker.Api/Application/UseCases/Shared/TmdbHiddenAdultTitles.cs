using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.ContentWarnings;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public sealed class TmdbHiddenAdultTitles : IHiddenAdultTitles
{
    private readonly ITmdbMovieSearch _tmdb;
    private readonly MoviePickerOptions _options;

    public TmdbHiddenAdultTitles(ITmdbMovieSearch tmdb, IOptions<MoviePickerOptions> options)
    {
        _tmdb = tmdb;
        _options = options.Value;
    }

    public async Task<IReadOnlyList<Movie>> LeaveOutOfTheDrawAsync(Event night, IReadOnlyList<Movie> movies, CancellationToken ct)
    {
        if (!night.HidesAdultTitles || movies.Count == 0)
            return movies;

        var enrichments = await TmdbEnrichments.LoadAsync(
            movies.Select(movie => (movie.TmdbId, movie.MediaType)), _tmdb, _options, CatalogLanguage.French, ct);
        return movies
            .Select(movie => IsAdult(enrichments.GetValueOrDefault((movie.TmdbId, movie.MediaType)))
                ? movie with { ExcludedFromWheel = true }
                : movie)
            .ToList();
    }

    public async Task<bool> IsHiddenAsync(Event night, Movie movie, CancellationToken ct)
    {
        var screened = await LeaveOutOfTheDrawAsync(night, [movie], ct);
        return night.HidesAdultTitles && screened[0].ExcludedFromWheel;
    }

    private static bool IsAdult(TmdbMovieEnrichment? enrichment) =>
        enrichment?.ContentWarnings?.Contains(ContentWarning.Adult) == true;
}
