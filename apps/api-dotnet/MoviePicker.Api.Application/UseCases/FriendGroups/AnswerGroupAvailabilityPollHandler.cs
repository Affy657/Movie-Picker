using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class AnswerGroupAvailabilityPollHandler : IAnswerGroupAvailabilityPollHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;

    public AnswerGroupAvailabilityPollHandler(IFriendGroupRepository groups, IUserRepository users, TimeProvider clock)
    {
        _groups = groups;
        _users = users;
        _clock = clock;
    }

    public async Task<GroupAvailabilityPollResponse> HandleAsync(
        string userId,
        string groupId,
        string pollId,
        string slotId,
        AvailabilityChoice? choice,
        CancellationToken ct = default)
    {
        var now = _clock.StorageNow();
        var (_, poll) = await GroupAvailabilityPollPolicy.RequireOpenAsync(_groups, userId, groupId, pollId, now, ct);
        var slot = poll.SlotOf(slotId) ?? throw Errors.AvailabilityPollSlotNotFound();
        if (AvailabilityPoll.HasStarted(slot, now))
            throw Errors.AvailabilityPollSlotStarted();
        await _users.RequireAccountAsync(userId, ct);

        if (!await _groups.AnswerAvailabilityPollAsync(groupId, pollId, userId, slot.Id, choice, ct))
            throw Errors.AvailabilityPollNotFound();

        var (group, answered) = await GroupAvailabilityPollPolicy.RequireOpenAsync(_groups, userId, groupId, pollId, now, ct);
        return GroupAvailabilityPollResponse.From(group, answered, userId, now);
    }
}
