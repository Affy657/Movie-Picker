using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Profile;

public sealed class GetUserWatchlistHandler : IGetUserWatchlistHandler
{
    private readonly ShownProfiles _profiles;
    private readonly IGetWatchlistHandler _watchlist;

    public GetUserWatchlistHandler(ShownProfiles profiles, IGetWatchlistHandler watchlist)
    {
        _profiles = profiles;
        _watchlist = watchlist;
    }

    public async Task<WatchlistResponse> HandleAsync(
        string handle,
        string? currentUserId,
        int skip,
        int? take,
        CancellationToken ct = default)
    {
        var user = await _profiles.RequireAsync(handle, currentUserId, ct);
        if (!PublicProfileGuard.CanSeeWatchlist(user, currentUserId))
            throw Errors.WatchlistNotFound();

        return await _watchlist.HandleAsync(user.Id, includeLetterboxd: currentUserId == user.Id, skip, take, ct);
    }
}
