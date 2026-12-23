using System.Globalization;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdRatings;

public interface IGetLetterboxdRatingHandler
{
    Task<LetterboxdRatingResponse> HandleAsync(int tmdbId, CancellationToken ct = default);
}

public sealed class GetLetterboxdRatingHandler : IGetLetterboxdRatingHandler
{
    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(3);

    private readonly ILetterboxdRatingSource _source;
    private readonly ITmdbMovieSearch _tmdb;
    private readonly SharedCacheReadThrough _cache;

    public GetLetterboxdRatingHandler(
        ILetterboxdRatingSource source,
        ITmdbMovieSearch tmdb,
        SharedCacheReadThrough cache)
    {
        _source = source;
        _tmdb = tmdb;
        _cache = cache;
    }

    public Task<LetterboxdRatingResponse> HandleAsync(int tmdbId, CancellationToken ct = default) =>
        _cache.GetOrLoadCheckedAsync(
            $"letterboxd-rating-v1:{tmdbId.ToString(CultureInfo.InvariantCulture)}",
            KeptFor,
            async token =>
            {
                var lookup = await LookUpAsync(tmdbId, token).ConfigureAwait(false);
                return new CacheLoad<LetterboxdRatingResponse>(ResponseOf(lookup.Rating), lookup.IsAnswered);
            },
            ct: ct);

    private async Task<LetterboxdRatingLookup> LookUpAsync(int tmdbId, CancellationToken ct)
    {
        TmdbMovieDetails? details;
        try
        {
            details = await _tmdb.GetDetailsAsync(tmdbId, MovieMediaType.Movie, CatalogLanguage.English, ct).ConfigureAwait(false);
        }
        catch (HttpRequestException)
        {
            return LetterboxdRatingLookup.Unavailable;
        }

        if (details is null)
            return LetterboxdRatingLookup.Unavailable;

        var film = new LetterboxdRatedFilm(
            tmdbId, details.Title, details.Extras?.OriginalTitle, YearOf(details.ReleaseDate));
        return await _source.FindAsync(film, ct).ConfigureAwait(false);
    }

    private static string? YearOf(string? releaseDate) =>
        releaseDate is { Length: >= 4 } ? releaseDate[..4] : null;

    private static LetterboxdRatingResponse ResponseOf(LetterboxdRating? rating) =>
        new()
        {
            Rating = rating is null
                ? null
                : new LetterboxdRatingDto { Average = rating.Average, Count = rating.Count, Url = rating.Url },
        };
}
