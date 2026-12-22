using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class RemoveGroupWatchlistItemHandler : IRemoveGroupWatchlistItemHandler
{
    private readonly IFriendGroupRepository _groups;

    public RemoveGroupWatchlistItemHandler(IFriendGroupRepository groups)
    {
        _groups = groups;
    }

    public async Task HandleAsync(string userId, string groupId, MovieListTitle title, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var item = group.Watchlist.FirstOrDefault(entry => entry.TmdbId == title.TmdbId && entry.MediaType == title.MediaType);
        if (item is null)
            return;
        if (item.AddedByUserId != userId && group.OwnerId != userId)
            throw Errors.GroupWatchlistNotYours();

        await _groups.RemoveWatchlistItemAsync(groupId, title, ct);
    }
}
