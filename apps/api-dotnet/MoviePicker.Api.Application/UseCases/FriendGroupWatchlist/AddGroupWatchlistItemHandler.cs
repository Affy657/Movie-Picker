using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.MovieLists;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class AddGroupWatchlistItemHandler : IAddGroupWatchlistItemHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupWatchlistReader _watchlists;
    private readonly MovieListItemFactory _items;
    private readonly WatchedHistoryReader _history;
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;

    public AddGroupWatchlistItemHandler(
        IFriendGroupRepository groups,
        GroupWatchlistReader watchlists,
        MovieListItemFactory items,
        WatchedHistoryReader history,
        IUserRepository users,
        TimeProvider clock)
    {
        _groups = groups;
        _watchlists = watchlists;
        _items = items;
        _history = history;
        _users = users;
        _clock = clock;
    }

    public async Task<MovieListItemAddition> HandleAsync(
        string userId,
        string groupId,
        AddWatchlistItemRequest request,
        CancellationToken ct = default)
    {
        var (item, created) = await AddAsync(userId, groupId, request, ct);
        var watchedTask = _history.ReadKeysAsync(userId, ct);
        var peopleTask = MovieListPeople.LoadAsync(_users, item.AddedByUserId is { } author ? [author] : [], ct);
        await Task.WhenAll(watchedTask, peopleTask);
        return new MovieListItemAddition(
            MovieListItemResponse.From(
                item,
                (await watchedTask).Contains(item.TmdbId, item.MediaType),
                (await peopleTask).Find(item.AddedByUserId)),
            created);
    }

    private async Task<(MovieListItem Item, bool Created)> AddAsync(
        string userId,
        string groupId,
        AddWatchlistItemRequest request,
        CancellationToken ct)
    {
        var title = new MovieListTitle(request.TmdbId, request.MediaType);
        var watchlist = await ReadAsync(userId, groupId, ct);
        if (AlreadySettled(watchlist, title) is { } settled)
            return (settled, false);

        foreach (var seen in watchlist.SeenTogether)
            await _groups.RemoveWatchlistItemAsync(groupId, new MovieListTitle(seen.TmdbId, seen.MediaType), ct);

        var item = await _items.CreateAsync(request, _clock.StorageNow(), ct) with { AddedByUserId = userId };
        if (await _groups.AddWatchlistItemAsync(groupId, item, FriendGroup.MaxWatchlistItems, ct))
            return (item, true);

        return AlreadySettled(await ReadAsync(userId, groupId, ct), title) is { } winner
            ? (winner, false)
            : throw Errors.ConcurrentUpdate();
    }

    private async Task<GroupWatchlist> ReadAsync(string userId, string groupId, CancellationToken ct) =>
        await _watchlists.ReadAsync(await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct), ct);

    private static MovieListItem? AlreadySettled(GroupWatchlist watchlist, MovieListTitle title)
    {
        if (watchlist.Find(title) is { } existing)
            return existing;
        if (watchlist.Visible.Count >= FriendGroup.MaxWatchlistItems)
            throw Errors.MovieListFull(FriendGroup.MaxWatchlistItems);
        return null;
    }
}
