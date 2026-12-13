using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class RecordPopcornScoreRequest
{
    [Required]
    [Range(1, PopcornScore.MaxScore)]
    public int Score { get; init; }

    [Required]
    [Range(1, PopcornScore.MaxSeconds)]
    public int Seconds { get; init; }

    [RegularExpression(@"^\d{4}-\d{2}-\d{2}$", ErrorMessage = "week must be YYYY-MM-DD")]
    public string? Week { get; init; }
}

public sealed class PopcornPlayerResponse
{
    public string Id { get; init; } = string.Empty;
    public string DisplayName { get; init; } = string.Empty;
    public string AvatarId { get; init; } = string.Empty;
    public AvatarFrame? AvatarFrame { get; init; }
    public string? Handle { get; init; }
    public AccentColor AccentColor { get; init; }
    public int Best { get; init; }
    public int WeekBest { get; init; }
    public bool IsMe { get; init; }

    public static PopcornPlayerResponse From(User user, string week, bool isMe)
    {
        var person = DisplayedPerson.From(user);
        return new PopcornPlayerResponse
        {
            Id = person.UserId,
            DisplayName = person.DisplayName,
            AvatarId = person.AvatarId,
            AvatarFrame = person.AvatarFrame,
            Handle = person.PublicHandle,
            AccentColor = person.AccentColor,
            Best = user.PopcornBest,
            WeekBest = user.PopcornWeek == week ? user.PopcornWeekBest : 0,
            IsMe = isMe
        };
    }
}

public sealed class PopcornScoresResponse
{
    public string Week { get; init; } = string.Empty;
    public IReadOnlyList<PopcornPlayerResponse> Players { get; init; } = [];
}
