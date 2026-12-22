using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.MovieLists;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public interface IListGroupWatchlistsHandler
{
    Task<FriendGroupWatchlistsResponse> HandleAsync(string userId, MovieListTitle? probe, CancellationToken ct = default);
}

public interface IGetGroupWatchlistHandler
{
    Task<FriendGroupWatchlistResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default);
}

public interface IAddGroupWatchlistItemHandler
{
    Task<MovieListItemAddition> HandleAsync(
        string userId,
        string groupId,
        AddWatchlistItemRequest request,
        CancellationToken ct = default);
}

public interface IRemoveGroupWatchlistItemHandler
{
    Task HandleAsync(string userId, string groupId, MovieListTitle title, CancellationToken ct = default);
}

public interface IGetGroupWatchlistAvailabilityHandler
{
    Task<WatchlistAvailabilityResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default);
}

public interface IGetGroupSharedWishesHandler
{
    Task<FriendGroupSharedWishesResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default);
}
