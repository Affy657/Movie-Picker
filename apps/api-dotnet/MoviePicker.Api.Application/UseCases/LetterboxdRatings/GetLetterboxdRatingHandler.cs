using System.Globalization;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.LetterboxdRatings;

public interface IGetLetterboxdRatingHandler
{
    Task<LetterboxdRatingResponse> HandleAsync(int tmdbId, CancellationToken ct = default);
}

public sealed class GetLetterboxdRatingHandler : IGetLetterboxdRatingHandler
{
    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(3);

    private readonly ILetterboxdRatingSource _source;
    private readonly SharedCacheReadThrough _cache;

    public GetLetterboxdRatingHandler(ILetterboxdRatingSource source, SharedCacheReadThrough cache)
    {
        _source = source;
        _cache = cache;
    }

    public Task<LetterboxdRatingResponse> HandleAsync(int tmdbId, CancellationToken ct = default) =>
        _cache.GetOrLoadCheckedAsync(
            $"letterboxd-rating-v1:{tmdbId.ToString(CultureInfo.InvariantCulture)}",
            KeptFor,
            async token =>
            {
                var lookup = await _source.FindAsync(tmdbId, token).ConfigureAwait(false);
                return new CacheLoad<LetterboxdRatingResponse>(ResponseOf(lookup.Rating), lookup.IsAnswered);
            },
            ct: ct);

    private static LetterboxdRatingResponse ResponseOf(LetterboxdRating? rating) =>
        new()
        {
            Rating = rating is null
                ? null
                : new LetterboxdRatingDto { Average = rating.Average, Count = rating.Count, Url = rating.Url },
        };
}
