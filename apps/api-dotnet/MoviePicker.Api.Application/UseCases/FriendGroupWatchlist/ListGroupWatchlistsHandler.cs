using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class ListGroupWatchlistsHandler : IListGroupWatchlistsHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupWatchlistReader _watchlists;

    public ListGroupWatchlistsHandler(IFriendGroupRepository groups, GroupWatchlistReader watchlists)
    {
        _groups = groups;
        _watchlists = watchlists;
    }

    public async Task<FriendGroupWatchlistsResponse> HandleAsync(string userId, MovieListTitle? probe, CancellationToken ct = default)
    {
        var groups = await _groups.ListAdmittingAsync(userId, ct);
        var watchlists = await Task.WhenAll(groups.Select(group => _watchlists.ReadAsync(group, ct)));
        return new FriendGroupWatchlistsResponse
        {
            Items = [.. groups.Select((group, index) => new FriendGroupWatchlistSummaryResponse
            {
                GroupId = group.Id,
                GroupName = group.Name,
                ItemCount = watchlists[index].Visible.Count,
                ContainsMovie = probe is not null && watchlists[index].Find(probe) is not null
            })]
        };
    }
}
