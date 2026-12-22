using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public interface IOpenGroupAvailabilityPollHandler
{
    Task<GroupAvailabilityPollResponse> HandleAsync(
        string userId,
        string groupId,
        OpenGroupAvailabilityPollRequest request,
        CancellationToken ct = default);
}

public interface IAnswerGroupAvailabilityPollHandler
{
    Task<GroupAvailabilityPollResponse> HandleAsync(
        string userId,
        string groupId,
        string pollId,
        string slotId,
        AvailabilityChoice? choice,
        CancellationToken ct = default);
}

public interface IUpdateGroupAvailabilityPollHandler
{
    Task<GroupAvailabilityPollResponse> HandleAsync(
        string userId,
        string groupId,
        string pollId,
        UpdateGroupAvailabilityPollRequest request,
        CancellationToken ct = default);
}

public interface ICloseGroupAvailabilityPollHandler
{
    Task HandleAsync(string userId, string groupId, string pollId, CancellationToken ct = default);
}
