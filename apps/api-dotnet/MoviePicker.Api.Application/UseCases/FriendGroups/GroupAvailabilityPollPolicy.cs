using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public static class GroupAvailabilityPollPolicy
{
    public static string? CleanTitle(string? raw) =>
        Optional(raw, AvailabilityPoll.MaxTitleLength, Errors.AvailabilityPollTitleTooLong);

    public static IReadOnlyList<AvailabilitySlot> Slots(IReadOnlyList<GroupAvailabilitySlotRequest> requested, DateTimeOffset now)
    {
        if (requested.Count is < AvailabilityPoll.MinSlots or > AvailabilityPoll.MaxSlots)
            throw Errors.AvailabilityPollSlotCount(AvailabilityPoll.MinSlots, AvailabilityPoll.MaxSlots);

        var slots = requested
            .Select(slot => (Start: EventStartPolicy.StartOf(slot.Date, slot.Time, now), Slot: slot))
            .ToList();
        if (slots.Exists(slot => slot.Start <= now))
            throw Errors.AvailabilityPollSlotStarted();
        if (slots.DistinctBy(slot => slot.Start).Count() != slots.Count)
            throw Errors.AvailabilityPollSlotDuplicate();

        return
        [
            .. slots
                .OrderBy(slot => slot.Start)
                .Select(slot => new AvailabilitySlot(
                    Guid.NewGuid().ToString("N")[..12],
                    slot.Slot.Date,
                    slot.Slot.Time,
                    Optional(slot.Slot.Note, AvailabilityPoll.MaxNoteLength, Errors.AvailabilityPollNoteTooLong)))
        ];
    }

    public static AvailabilityPoll RequireOpen(FriendGroup group, string pollId, DateTimeOffset now) =>
        group.OpenPoll(now) is { } poll && string.Equals(poll.Id, pollId, StringComparison.Ordinal)
            ? poll
            : throw Errors.AvailabilityPollNotFound();

    public static AvailabilityPoll RequireDecider(FriendGroup group, string pollId, string userId, DateTimeOffset now)
    {
        var poll = RequireOpen(group, pollId, now);
        return group.DecidesPoll(poll, userId) ? poll : throw Errors.AvailabilityPollDecisionReserved();
    }

    public static async Task<(FriendGroup Group, AvailabilityPoll Poll)> RequireOpenAsync(
        IFriendGroupRepository groups,
        string userId,
        string groupId,
        string pollId,
        DateTimeOffset now,
        CancellationToken ct)
    {
        var group = await FriendGroupPolicy.RequireAsync(groups, userId, groupId, ct);
        return (group, RequireOpen(group, pollId, now));
    }

    public static async Task<(FriendGroup Group, AvailabilityPoll Poll)> RequireDeciderAsync(
        IFriendGroupRepository groups,
        string userId,
        string groupId,
        string pollId,
        DateTimeOffset now,
        CancellationToken ct)
    {
        var group = await FriendGroupPolicy.RequireAsync(groups, userId, groupId, ct);
        return (group, RequireDecider(group, pollId, userId, now));
    }

    private static string? Optional(string? raw, int maxLength, Func<int, BadRequestException> tooLong)
    {
        var cleaned = UserText.Clean(raw);
        if (!UserText.HasVisibleCharacter(cleaned))
            return null;
        return cleaned.Length > maxLength ? throw tooLong(maxLength) : cleaned;
    }
}
