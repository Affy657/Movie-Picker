using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;

namespace MoviePicker.Api.Application.UseCases.Watchlist;

public sealed class GetWatchlistAvailabilityHandler : IGetWatchlistAvailabilityHandler
{
    private readonly IWatchlistRepository _watchlist;
    private readonly ITmdbMovieSearch _tmdbMovieSearch;
    private readonly MoviePickerOptions _options;

    public GetWatchlistAvailabilityHandler(
        IWatchlistRepository watchlist,
        ITmdbMovieSearch tmdbMovieSearch,
        IOptions<MoviePickerOptions> options)
    {
        _watchlist = watchlist;
        _tmdbMovieSearch = tmdbMovieSearch;
        _options = options.Value;
    }

    public async Task<WatchlistAvailabilityResponse> HandleAsync(
        string userId,
        int skip = 0,
        int? take = null,
        CancellationToken ct = default)
    {
        if (!_options.HasTmdbCredentials)
            return new WatchlistAvailabilityResponse();

        var effectiveSkip = Math.Max(0, skip);
        var effectiveTake = Math.Clamp(take ?? GetWatchlistHandler.MaxTake, 1, GetWatchlistHandler.MaxTake);
        var items = await _watchlist.ListPageByUserIdAsync(userId, effectiveSkip, effectiveTake, ct);
        var total = await _watchlist.CountByUserIdAsync(userId, ct);
        var hasMore = effectiveSkip + items.Count < total;
        return await TitleAvailability.ResolveAsync(
            _tmdbMovieSearch,
            _options,
            [.. items.Select(item => (item.TmdbId, item.MediaType))],
            hasMore,
            ct);
    }
}
