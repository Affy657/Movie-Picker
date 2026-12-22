using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class UpdateGroupAvailabilityPollHandler : IUpdateGroupAvailabilityPollHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly TimeProvider _clock;

    public UpdateGroupAvailabilityPollHandler(IFriendGroupRepository groups, TimeProvider clock)
    {
        _groups = groups;
        _clock = clock;
    }

    public async Task<GroupAvailabilityPollResponse> HandleAsync(
        string userId,
        string groupId,
        string pollId,
        UpdateGroupAvailabilityPollRequest request,
        CancellationToken ct = default)
    {
        var now = _clock.StorageNow();
        var (group, poll) = await GroupAvailabilityPollPolicy.RequireDeciderAsync(_groups, userId, groupId, pollId, now, ct);
        var title = GroupAvailabilityPollPolicy.CleanTitle(request.Title);

        if (!await _groups.RetitleAvailabilityPollAsync(groupId, pollId, title, ct))
            throw Errors.AvailabilityPollNotFound();

        return GroupAvailabilityPollResponse.From(group, poll with { Title = title }, userId, now);
    }
}
