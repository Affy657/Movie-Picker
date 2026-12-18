using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain.AvatarFrames;

namespace MoviePicker.Api.Application.DTOs;

public sealed record AvatarFramesResponse
{
    public AvatarFrame? Selected { get; init; }
    public IReadOnlyList<AvatarFrameItem> Frames { get; init; } = [];
}

public sealed record AvatarFrameItem
{
    public AvatarFrame Id { get; init; }
    public bool Unlocked { get; init; }
    public int Current { get; init; }
    public int Target { get; init; }
}

public sealed class SetAvatarFrameRequest
{
    [Required(ErrorMessage = "frame is required")]
    [EnumDataType(typeof(AvatarFrame))]
    public AvatarFrame? Frame { get; init; }
}
