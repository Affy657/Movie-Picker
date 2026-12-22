using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class CloseGroupAvailabilityPollHandler : ICloseGroupAvailabilityPollHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly TimeProvider _clock;

    public CloseGroupAvailabilityPollHandler(IFriendGroupRepository groups, TimeProvider clock)
    {
        _groups = groups;
        _clock = clock;
    }

    public async Task HandleAsync(string userId, string groupId, string pollId, CancellationToken ct = default)
    {
        await GroupAvailabilityPollPolicy.RequireDeciderAsync(_groups, userId, groupId, pollId, _clock.StorageNow(), ct);

        if (!await _groups.CloseAvailabilityPollAsync(groupId, pollId, ct))
            throw Errors.AvailabilityPollNotFound();
    }
}
