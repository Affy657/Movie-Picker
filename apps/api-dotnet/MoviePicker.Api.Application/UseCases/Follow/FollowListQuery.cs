using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Follow;

internal static class FollowListQuery
{
    public static async Task<FollowListResponse> BuildAsync(
        ShownProfiles profiles,
        IUserRepository users,
        IFollowRepository follows,
        string handle,
        string? currentUserId,
        Func<string, CancellationToken, Task<IReadOnlyList<string>>> getTargetIds,
        CancellationToken ct)
    {
        var user = await profiles.RequireAsync(handle, currentUserId, ct);

        var ids = await getTargetIds(user.Id, ct);
        if (ids.Count == 0)
            return new FollowListResponse { Items = [] };

        var listed = await users.ListByIdsAsync(ids, ct);

        HashSet<string>? followingSet = null;
        if (currentUserId is not null)
        {
            var myFollowingIds = await follows.GetFollowingIdsAsync(currentUserId, ct: ct);
            followingSet = [.. myFollowingIds];
        }

        var orderedItems = ids
            .Select(id => listed.FirstOrDefault(u => u.Id == id))
            .Where(u => u is not null && (u.IsProfileShown || u.Id == currentUserId || user.Id == currentUserId))
            .Select(u => FollowUserItem.From(DisplayedPerson.From(u!), FollowStateFor(u!, followingSet)))
            .ToList();

        return new FollowListResponse { Items = orderedItems };
    }

    private static bool? FollowStateFor(User listed, HashSet<string>? followingSet)
    {
        if (followingSet is null)
            return null;
        if (followingSet.Contains(listed.Id))
            return true;
        return listed.IsProfileShown ? false : null;
    }
}
