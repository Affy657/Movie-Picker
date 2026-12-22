using System.ComponentModel.DataAnnotations;

namespace MoviePicker.Api.Application.DTOs;

public sealed class GuestJoinResponse
{
    public ParticipantResponse Participant { get; init; } = null!;
    public bool IsNew { get; init; }
    public string ReturnToken { get; init; } = string.Empty;
}

public sealed class GuestResumeRequest
{
    [Required]
    [MaxLength(200)]
    public string Token { get; init; } = string.Empty;
}

public sealed class GuestResumeResponse
{
    public string DisplayName { get; init; } = string.Empty;
}
