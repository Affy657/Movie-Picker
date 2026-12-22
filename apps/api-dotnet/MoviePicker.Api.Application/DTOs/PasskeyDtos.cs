using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain.Passkeys;

namespace MoviePicker.Api.Application.DTOs;

public sealed class PasskeyOptionsResponse
{
    public string Options { get; init; } = string.Empty;
    public string Token { get; init; } = string.Empty;
}

public sealed class StartPasskeyRegistrationRequest
{
    [MaxLength(1024)]
    public string? CurrentPassword { get; init; }
}

public sealed class FinishPasskeyCeremonyRequest
{
    [Required(ErrorMessage = "Token is required")]
    [MaxLength(8192)]
    public string Token { get; init; } = string.Empty;

    [Required(ErrorMessage = "Credential is required")]
    [MaxLength(16384)]
    public string Credential { get; init; } = string.Empty;

    [MaxLength(2048)]
    public string? ReturnTo { get; init; }

    [MaxLength(16)]
    public string? Locale { get; init; }
}

public sealed class StartPasskeySignUpRequest
{
    [Required(ErrorMessage = "E-mail is required")]
    [EmailAddress(ErrorMessage = "Invalid e-mail format")]
    [MaxLength(254)]
    public string Email { get; init; } = string.Empty;

    [Required(ErrorMessage = "Display name is required")]
    [MaxLength(80)]
    public string DisplayName { get; init; } = string.Empty;
}

public sealed class RenamePasskeyRequest
{
    [Required(ErrorMessage = "Name is required")]
    [MaxLength(200)]
    public string Name { get; init; } = string.Empty;
}

public sealed class PasskeyResponse
{
    public string Id { get; init; } = string.Empty;
    public string? Name { get; init; }
    public PasskeyAuthenticator Authenticator { get; init; }
    public string? Browser { get; init; }
    public string? OperatingSystem { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? LastUsedAt { get; init; }
}

public sealed class PasskeyListResponse
{
    public IReadOnlyList<PasskeyResponse> Items { get; init; } = Array.Empty<PasskeyResponse>();
}

public sealed class PasskeySignInResponse
{
    public string UserId { get; init; } = string.Empty;
    public string DisplayName { get; init; } = string.Empty;
    public string PasskeyId { get; init; } = string.Empty;
}
