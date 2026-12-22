using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class GroupAvailabilitySlotRequest
{
    [Required]
    [RegularExpression(@"^\d{4}-\d{2}-\d{2}$", ErrorMessage = "Expected date format: YYYY-MM-DD")]
    public string Date { get; init; } = string.Empty;

    [Required]
    [RegularExpression(@"^\d{2}:\d{2}$", ErrorMessage = "Expected time format: HH:mm")]
    public string Time { get; init; } = string.Empty;

    [MaxLength(200)]
    public string? Note { get; init; }
}

public sealed class OpenGroupAvailabilityPollRequest
{
    [MaxLength(200)]
    public string? Title { get; init; }

    [Required]
    [MaxLength(20)]
    public IReadOnlyList<GroupAvailabilitySlotRequest> Slots { get; init; } = [];
}

public sealed class UpdateGroupAvailabilityPollRequest
{
    [MaxLength(200)]
    public string? Title { get; init; }
}

public sealed class AnswerGroupAvailabilityPollRequest
{
    [Required]
    public AvailabilityChoice? Choice { get; init; }
}

public sealed class GroupAvailabilityAnswerResponse
{
    public string UserId { get; init; } = string.Empty;
    public AvailabilityChoice Choice { get; init; }
}

public sealed class GroupAvailabilitySlotResponse
{
    public string Id { get; init; } = string.Empty;
    public string Date { get; init; } = string.Empty;
    public string Time { get; init; } = string.Empty;
    public string? Note { get; init; }
    public bool HasStarted { get; init; }
    public IReadOnlyList<GroupAvailabilityAnswerResponse> Answers { get; init; } = [];
}

public sealed class GroupAvailabilityPollResponse
{
    public string Id { get; init; } = string.Empty;
    public string AuthorId { get; init; } = string.Empty;
    public string? Title { get; init; }
    public bool CanDecide { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset ClosesAt { get; init; }
    public IReadOnlyList<GroupAvailabilitySlotResponse> Slots { get; init; } = [];

    public static GroupAvailabilityPollResponse From(FriendGroup group, AvailabilityPoll poll, string viewerId, DateTimeOffset now)
    {
        var answers = group.AnswersOf(poll);
        return new GroupAvailabilityPollResponse
        {
            Id = poll.Id,
            AuthorId = poll.AuthorUserId,
            Title = poll.Title,
            CanDecide = group.DecidesPoll(poll, viewerId),
            CreatedAt = poll.CreatedAt,
            ClosesAt = poll.ClosesAt,
            Slots =
            [
                .. poll.Slots.Select(slot => new GroupAvailabilitySlotResponse
                {
                    Id = slot.Id,
                    Date = slot.Date,
                    Time = slot.Time,
                    Note = slot.Note,
                    HasStarted = AvailabilityPoll.HasStarted(slot, now),
                    Answers =
                    [
                        .. answers
                            .Where(answer => answer.SlotId == slot.Id)
                            .Select(answer => new GroupAvailabilityAnswerResponse { UserId = answer.UserId, Choice = answer.Choice })
                    ]
                })
            ]
        };
    }
}
