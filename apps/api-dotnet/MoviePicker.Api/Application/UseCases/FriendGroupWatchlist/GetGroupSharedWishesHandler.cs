using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class GetGroupSharedWishesHandler : IGetGroupSharedWishesHandler
{
    public const int MaxShown = 200;

    private const int MinWishers = 2;

    private readonly IFriendGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly IWatchlistRepository _watchlists;
    private readonly GroupWatchlistReader _groupWatchlists;

    public GetGroupSharedWishesHandler(
        IFriendGroupRepository groups,
        IUserRepository users,
        IWatchlistRepository watchlists,
        GroupWatchlistReader groupWatchlists)
    {
        _groups = groups;
        _users = users;
        _watchlists = watchlists;
        _groupWatchlists = groupWatchlists;
    }

    public async Task<FriendGroupSharedWishesResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var memberIds = new[] { group.OwnerId }.Concat(group.Members.Select(member => member.UserId)).Distinct(StringComparer.Ordinal).ToList();
        var people = await _users.ListByIdsAsync(memberIds, ct);
        var wishers = people.Where(person => person.IsProfilePublic && person.IsWatchlistPublic).Select(person => person.Id).ToList();
        if (wishers.Count < MinWishers)
            return new FriendGroupSharedWishesResponse();

        var wishes = await _watchlists.ListSharedTitlesAsync(wishers, MinWishers, ct);
        if (wishes.Count == 0)
            return new FriendGroupSharedWishesResponse();

        var watchedTogether = await _groupWatchlists.LastWatchedTogetherAsync(group, ct);
        var inGroupList = group.Watchlist.Select(item => new MovieListTitle(item.TmdbId, item.MediaType)).ToHashSet();

        return new FriendGroupSharedWishesResponse
        {
            Items = [.. wishes
                .Where(wish => !watchedTogether.ContainsKey(wish.Key))
                .OrderBy(wish => inGroupList.Contains(wish.Key))
                .ThenByDescending(wish => wish.UserIds.Count)
                .ThenByDescending(wish => wish.Latest.CreatedAt)
                .ThenBy(wish => wish.Key.TmdbId)
                .Take(MaxShown)
                .Select(wish => ToResponse(wish, inGroupList.Contains(wish.Key), memberIds))]
        };
    }

    private static FriendGroupSharedWishResponse ToResponse(
        SharedWatchlistTitle wish,
        bool inGroupWatchlist,
        List<string> groupOrder)
    {
        var latest = wish.Latest;
        return new FriendGroupSharedWishResponse
        {
            TmdbId = latest.TmdbId,
            MediaType = latest.MediaType,
            Title = latest.Title,
            Year = latest.Year,
            PosterPath = latest.PosterPath,
            VoteAverage = latest.VoteAverage,
            RuntimeMinutes = latest.RuntimeMinutes,
            GenreIds = latest.GenreIds,
            MemberIds = [.. groupOrder.Where(wish.UserIds.Contains)],
            InGroupWatchlist = inGroupWatchlist
        };
    }
}
