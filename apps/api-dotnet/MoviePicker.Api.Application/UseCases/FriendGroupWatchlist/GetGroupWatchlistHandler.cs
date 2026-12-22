using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.MovieLists;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class GetGroupWatchlistHandler : IGetGroupWatchlistHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupWatchlistReader _watchlists;
    private readonly WatchedHistoryReader _history;
    private readonly IUserRepository _users;

    public GetGroupWatchlistHandler(
        IFriendGroupRepository groups,
        GroupWatchlistReader watchlists,
        WatchedHistoryReader history,
        IUserRepository users)
    {
        _groups = groups;
        _watchlists = watchlists;
        _history = history;
        _users = users;
    }

    public async Task<FriendGroupWatchlistResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var items = (await _watchlists.ReadAsync(group, ct)).LatestFirst().ToList();
        var watchedTask = _history.ReadKeysAsync(userId, ct);
        var peopleTask = MovieListPeople.LoadAsync(_users, items.Select(item => item.AddedByUserId).OfType<string>(), ct);
        await Task.WhenAll(watchedTask, peopleTask);
        var watched = await watchedTask;
        var people = await peopleTask;
        return new FriendGroupWatchlistResponse
        {
            GroupId = group.Id,
            GroupName = group.Name,
            Role = group.RoleOf(userId) ?? FriendGroupRole.Member,
            Items = [.. items.Select(item => MovieListItemResponse.From(
                item,
                watched.Contains(item.TmdbId, item.MediaType),
                people.Find(item.AddedByUserId)))]
        };
    }
}
