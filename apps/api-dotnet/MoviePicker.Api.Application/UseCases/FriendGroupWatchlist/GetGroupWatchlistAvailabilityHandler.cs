using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class GetGroupWatchlistAvailabilityHandler : IGetGroupWatchlistAvailabilityHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupWatchlistReader _watchlists;
    private readonly ITmdbMovieSearch _tmdb;
    private readonly MoviePickerOptions _options;

    public GetGroupWatchlistAvailabilityHandler(
        IFriendGroupRepository groups,
        GroupWatchlistReader watchlists,
        ITmdbMovieSearch tmdb,
        IOptions<MoviePickerOptions> options)
    {
        _groups = groups;
        _watchlists = watchlists;
        _tmdb = tmdb;
        _options = options.Value;
    }

    public async Task<WatchlistAvailabilityResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        if (!_options.HasTmdbCredentials)
            return new WatchlistAvailabilityResponse();

        var titles = (await _watchlists.ReadAsync(group, ct)).LatestFirst()
            .Select(item => (item.TmdbId, item.MediaType))
            .ToList();
        return await TitleAvailability.ResolveAsync(_tmdb, _options, titles, hasMore: false, ct);
    }
}
