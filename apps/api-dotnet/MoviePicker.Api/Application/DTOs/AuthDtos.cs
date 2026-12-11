using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using MoviePicker.Api.Application.Avatars;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;

namespace MoviePicker.Api.Application.DTOs;

public sealed class RegisterRequest
{
    [Required(ErrorMessage = "E-mail is required")]
    [EmailAddress(ErrorMessage = "Invalid e-mail format")]
    [MaxLength(254)]
    public string Email { get; init; } = string.Empty;

    [Required(ErrorMessage = "Password is required")]
    [MinLength(1)]
    [MaxLength(1024)]
    public string Password { get; init; } = string.Empty;

    [Required(ErrorMessage = "Display name is required")]
    [MaxLength(80)]
    public string DisplayName { get; init; } = string.Empty;

    [MaxLength(2048)]
    public string? ReturnTo { get; init; }

    [MaxLength(16)]
    public string? Locale { get; init; }
}

public sealed class RegisterResponse
{
    public string UserId { get; init; } = string.Empty;
    public string DisplayName { get; init; } = string.Empty;
}

public sealed class LoginRequest
{
    [Required(ErrorMessage = "E-mail is required")]
    [EmailAddress(ErrorMessage = "Invalid e-mail format")]
    [MaxLength(254)]
    public string Email { get; init; } = string.Empty;

    [Required(ErrorMessage = "Password is required")]
    public string Password { get; init; } = string.Empty;

    [MaxLength(2048)]
    public string? ReturnTo { get; init; }
}

public sealed class LoginResponse
{
    public string UserId { get; init; } = string.Empty;
    public string DisplayName { get; init; } = string.Empty;
    public bool TwoFactorRequired { get; init; }
}

public sealed class UserProfileResponse
{
    public string UserId { get; init; } = string.Empty;
    public string DisplayName { get; init; } = string.Empty;

    public string EmailMasked { get; init; } = string.Empty;
    public string Email { get; init; } = string.Empty;
    public DateTimeOffset? EmailVerifiedAt { get; init; }
    public UiThemePreference UiTheme { get; init; }
    public AccentColor AccentColor { get; init; }
    public RatingScale RatingScale { get; init; }
    public bool DimWatched { get; init; }
    public IReadOnlyList<TriggerWarning> HiddenTriggerWarnings { get; init; } = [];
    public string AvatarId { get; init; } = string.Empty;
    public string? AvatarPhotoId { get; init; }
    public string GeneratedAvatarId { get; init; } = string.Empty;
    public AvatarFrame? AvatarFrame { get; init; }
    public string Handle { get; init; } = string.Empty;
    public string? Bio { get; init; }
    public bool IsProfilePublic { get; init; } = true;
    public bool IsWatchlistPublic { get; init; } = true;
    public bool IsWatchedPublic { get; init; } = true;
    public string? LetterboxdUsername { get; init; }
    public DateTimeOffset? LetterboxdLastSyncAt { get; init; }
    public string? LetterboxdLastSyncError { get; init; }
    public int LetterboxdPendingReconciliationCount { get; init; }
    public bool LetterboxdSyncWatchlist { get; init; } = true;
    public bool LetterboxdSyncWatched { get; init; } = true;
    public int LetterboxdWatchlistCount { get; init; }
    public int LetterboxdWatchedCount { get; init; }
    public bool HasPassword { get; init; } = true;
    public bool TwoFactorEnabled { get; init; }
    public int BackupCodesRemaining { get; init; }
    public int PasskeyCount { get; init; }
    public DateTimeOffset? PasskeyPromptSnoozedUntil { get; init; }
    public IReadOnlyList<string> LinkedProviders { get; init; } = Array.Empty<string>();
    public IReadOnlyList<FavoriteTitleResponse> Favorites { get; init; } = [];
    public ProfileBannerResponse? Banner { get; init; }
    public string? BannerPhotoUrl { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
}

public sealed class PatchUserProfileRequest
{
    [MaxLength(80)]
    public string? DisplayName { get; init; }

    [RegularExpression("^(system|light|dark)$", ErrorMessage = "uiTheme must be system, light or dark")]
    public string? UiTheme { get; init; }

    [RegularExpression(
        "^(default|blue|teal|green|lime|gold|orange|pink|purple|red|cyan|indigo)$",
        ErrorMessage = "accentColor must be default, blue, teal, green, lime, gold, orange, pink or purple")]
    public string? AccentColor { get; init; }

    [RegularExpression("^(five|ten)$", ErrorMessage = "ratingScale must be five or ten")]
    public string? RatingScale { get; init; }

    public bool? DimWatched { get; init; }

    public IReadOnlyList<TriggerWarning>? HiddenTriggerWarnings { get; init; }

    [RegularExpression(
        "^(alpha|beta|bolt|byte|crux|delta|flux|forge|gamma|jolt|kilo|laser|dex|sigma|droid|theta|chip|vibe|cute|wink|hero|halo|grin|cool|keen|jazz|fizz|zest|bold|epic|bask|nod|glow|zoom|snap|luxe)$",
        ErrorMessage = "avatarId is invalid")]
    public string? AvatarId { get; init; }

    public bool? UseAvatarPhoto { get; init; }

    [MaxLength(20, ErrorMessage = "Handle is too long")]
    public string? Handle { get; init; }

    public string? Bio { get; init; }

    public bool? IsProfilePublic { get; init; }

    public bool? IsWatchlistPublic { get; init; }

    public bool? IsWatchedPublic { get; init; }

    [MaxLength(40, ErrorMessage = "Letterboxd username is too long")]
    public string? LetterboxdUsername { get; init; }

    public bool? LetterboxdSyncWatchlist { get; init; }

    public bool? LetterboxdSyncWatched { get; init; }
}

public sealed class ChangePasswordRequest
{
    public string? CurrentPassword { get; init; }

    [Required(ErrorMessage = "New password is required")]
    [MaxLength(1024)]
    public string NewPassword { get; init; } = string.Empty;
}

public sealed class DeleteAccountRequest
{
    public string? Password { get; init; }

    public string? Confirmation { get; init; }
}

public sealed class UploadAvatarPhotoRequest
{
    [Required(ErrorMessage = "contentType is required")]
    [RegularExpression("^image/(jpeg|png|webp)$", ErrorMessage = "contentType must be image/jpeg, image/png or image/webp")]
    public string ContentType { get; init; } = string.Empty;

    [Required(ErrorMessage = "base64Content is required")]
    [MaxLength(AvatarPhotoImage.MaxBase64Length, ErrorMessage = "base64Content is too long")]
    public string Base64Content { get; init; } = string.Empty;
}
