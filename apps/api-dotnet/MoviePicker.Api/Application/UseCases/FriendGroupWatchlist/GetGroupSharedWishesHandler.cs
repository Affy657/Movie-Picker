using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class GetGroupSharedWishesHandler : IGetGroupSharedWishesHandler
{
    public const int MaxShown = 12;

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
        var wishers = people.Where(person => person.IsWatchlistPublic).Select(person => person.Id).ToList();
        if (wishers.Count < MinWishers)
            return new FriendGroupSharedWishesResponse();

        var lists = await Task.WhenAll(wishers.Select(wisher => _watchlists.ListByUserIdAsync(wisher, ct: ct)));
        var wishes = lists
            .SelectMany(list => list)
            .GroupBy(item => new MovieListTitle(item.TmdbId, item.MediaType))
            .Select(entries => entries.DistinctBy(entry => entry.UserId, StringComparer.Ordinal).ToList())
            .Where(entries => entries.Count >= MinWishers)
            .ToList();
        if (wishes.Count == 0)
            return new FriendGroupSharedWishesResponse();

        var watchedTogether = await _groupWatchlists.LastWatchedTogetherAsync(group, ct);
        var inGroupList = group.Watchlist.Select(item => new MovieListTitle(item.TmdbId, item.MediaType)).ToHashSet();

        return new FriendGroupSharedWishesResponse
        {
            Items = [.. wishes
                .Where(entries => !watchedTogether.ContainsKey(TitleOf(entries[0])))
                .OrderBy(entries => inGroupList.Contains(TitleOf(entries[0])))
                .ThenByDescending(entries => entries.Count)
                .ThenByDescending(entries => entries.Max(entry => entry.CreatedAt))
                .Take(MaxShown)
                .Select(entries => ToResponse(entries, inGroupList))]
        };
    }

    private static MovieListTitle TitleOf(WatchlistItem item) => new(item.TmdbId, item.MediaType);

    private static FriendGroupSharedWishResponse ToResponse(List<WatchlistItem> entries, HashSet<MovieListTitle> inGroupList)
    {
        var latest = entries.MaxBy(entry => entry.CreatedAt)!;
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
            MemberIds = [.. entries.Select(entry => entry.UserId)],
            InGroupWatchlist = inGroupList.Contains(TitleOf(latest))
        };
    }
}
