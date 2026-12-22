using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Watchers;

public sealed class GetFriendsWatchedHandler : IGetFriendsWatchedHandler
{
    public const int FollowingCap = 200;

    private readonly IFollowRepository _follows;
    private readonly IFriendGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly TitleWatchers _watchers;

    public GetFriendsWatchedHandler(
        IFollowRepository follows,
        IFriendGroupRepository groups,
        IUserRepository users,
        TitleWatchers watchers)
    {
        _follows = follows;
        _groups = groups;
        _users = users;
        _watchers = watchers;
    }

    public async Task<FriendsWatchedResponse> HandleAsync(
        string userId,
        int tmdbId,
        MovieMediaType mediaType,
        CancellationToken ct = default)
    {
        if (tmdbId <= 0 || string.IsNullOrWhiteSpace(userId))
            return new FriendsWatchedResponse();

        var friendIds = await ListFriendIdsAsync(userId, ct);
        if (friendIds.Count == 0)
            return new FriendsWatchedResponse();

        var sharing = (await _users.ListByIdsAsync(friendIds, ct))
            .Where(user => user.IsProfilePublic && user.IsWatchedPublic && !string.IsNullOrEmpty(user.Handle))
            .ToDictionary(user => user.Id, StringComparer.Ordinal);
        var watches = await _watchers.ListAsync(sharing.Keys, [new MovieListTitle(tmdbId, mediaType)], ct);

        return new FriendsWatchedResponse
        {
            Friends = watches
                .Select(watch => (User: sharing[watch.UserId], watch.Rating))
                .OrderBy(friend => friend.User.DisplayName, StringComparer.CurrentCultureIgnoreCase)
                .ThenBy(friend => friend.User.Handle, StringComparer.Ordinal)
                .Select(friend => new FriendWatchedResponse
                {
                    Handle = friend.User.Handle,
                    DisplayName = friend.User.DisplayName,
                    AvatarId = friend.User.DisplayedAvatarId,
                    AvatarFrame = friend.User.AvatarFrame,
                    Rating = friend.Rating,
                })
                .ToList(),
        };
    }

    private async Task<HashSet<string>> ListFriendIdsAsync(string userId, CancellationToken ct)
    {
        var followingTask = _follows.GetFollowingIdsAsync(userId, FollowingCap, ct);
        var groupsTask = _groups.ListAdmittingAsync(userId, ct);
        await Task.WhenAll(followingTask, groupsTask);
        var friendIds = (await followingTask).ToHashSet(StringComparer.Ordinal);
        foreach (var group in await groupsTask)
        {
            friendIds.Add(group.OwnerId);
            friendIds.UnionWith(group.Members.Select(member => member.UserId));
        }

        friendIds.Remove(userId);
        return friendIds;
    }
}
