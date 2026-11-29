using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class GetFriendGroupHandler : IGetFriendGroupHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly FriendGroupNightsReader _nights;
    private readonly TimeProvider _clock;

    public GetFriendGroupHandler(IFriendGroupRepository groups, IUserRepository users, FriendGroupNightsReader nights, TimeProvider clock)
    {
        _groups = groups;
        _users = users;
        _nights = nights;
        _clock = clock;
    }

    public async Task<FriendGroupDetailResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var people = await FriendGroupPeople.LoadAsync(
            _users,
            [group.OwnerId, .. group.Members.Select(member => member.UserId)],
            ct);
        var nights = await _nights.ReadAsync(userId, group, ct);
        var now = _clock.StorageNow();
        var poll = group.OpenPoll(now) is { } open ? GroupAvailabilityPollResponse.From(group, open, userId, now) : null;
        return FriendGroupDetailResponse.From(group, people.AudienceOf(userId, group), people.MembersOf(group), nights, poll);
    }
}
