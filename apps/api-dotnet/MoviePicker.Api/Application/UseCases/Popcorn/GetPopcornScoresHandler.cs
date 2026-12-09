using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Popcorn;

public sealed class GetPopcornScoresHandler(
    IUserRepository users,
    IFollowRepository follows,
    IFriendGroupRepository groups,
    TimeProvider clock) : IGetPopcornScoresHandler
{
    public async Task<PopcornScoresResponse> HandleAsync(string userId, CancellationToken ct = default)
    {
        var me = await users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
        var friendIds = await FriendIdsAsync(userId, ct);
        var friends = friendIds.Count == 0 ? [] : await users.ListByIdsAsync(friendIds, ct);
        var week = PopcornScore.WeekOf(clock.GetUtcNow());

        var players = friends
            .Prepend(me)
            .Where(HasPlayed)
            .Select(player => PopcornPlayerResponse.From(player, week, player.Id == userId))
            .OrderByDescending(player => player.Best)
            .ThenBy(player => player.DisplayName, StringComparer.CurrentCulture)
            .ToList();

        return new PopcornScoresResponse { Week = week, Players = players };
    }

    private async Task<HashSet<string>> FriendIdsAsync(string userId, CancellationToken ct)
    {
        var followingTask = follows.GetFollowingIdsAsync(userId, ct: ct);
        var groupsTask = groups.ListAdmittingAsync(userId, ct);
        var ids = new HashSet<string>(await followingTask, StringComparer.Ordinal);
        foreach (var group in await groupsTask)
        {
            ids.Add(group.OwnerId);
            ids.UnionWith(group.Members.Select(member => member.UserId));
        }
        ids.Remove(userId);
        return ids;
    }

    private static bool HasPlayed(User user) => user.PopcornBest > 0;
}
