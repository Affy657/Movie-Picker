using System.ComponentModel.DataAnnotations;

namespace MoviePicker.Api.Application.DTOs;

public sealed record EmailVerificationRequest
{
    [MaxLength(16)]
    public string? Locale { get; init; }
}

public sealed record EmailVerificationConfirmRequest
{
    [MaxLength(1024)]
    public string Token { get; init; } = string.Empty;
}

public sealed record EmailChangeRequest
{
    [Required]
    [EmailAddress]
    [MaxLength(254)]
    public string NewEmail { get; init; } = string.Empty;

    [MaxLength(128)]
    public string? CurrentPassword { get; init; }

    [MaxLength(16)]
    public string? Locale { get; init; }
}
