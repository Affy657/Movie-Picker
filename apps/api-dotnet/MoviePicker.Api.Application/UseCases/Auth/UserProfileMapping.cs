using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth;

public static class UserProfileMapping
{
    public static UserProfileResponse ToResponse(User user) => new()
    {
        UserId = user.Id,
        DisplayName = user.DisplayName,
        IsGuest = user.IsGuest,
        EmailMasked = EmailMasking.Mask(user.Email),
        Email = user.Email,
        EmailVerifiedAt = user.EmailVerifiedAt,
        PendingEmail = user.PendingEmail,
        UiTheme = user.UiTheme,
        AccentColor = user.AccentColor,
        RatingScale = user.RatingScale,
        DimWatched = user.DimWatched,
        HiddenTriggerWarnings = user.HiddenTriggerWarnings,
        AvatarId = user.DisplayedAvatarId,
        AvatarPhotoId = user.AvatarPhoto?.AvatarId,
        GeneratedAvatarId = user.AvatarId,
        AvatarFrame = user.AvatarFrame,
        Handle = user.Handle,
        Bio = user.Bio,
        IsProfilePublic = user.IsProfilePublic,
        IsWatchlistPublic = user.IsWatchlistPublic,
        IsWatchedPublic = user.IsWatchedPublic,
        LetterboxdUsername = user.LetterboxdUsername,
        LetterboxdLastSyncAt = LetterboxdListStatus.LastSyncAtOf(user),
        LetterboxdLastSyncError = LetterboxdListStatus.LastErrorOf(user),
        LetterboxdPendingReconciliationCount = user.LetterboxdPendingReconciliationCount,
        LetterboxdSyncWatchlist = user.LetterboxdSyncWatchlist,
        LetterboxdSyncWatched = user.LetterboxdSyncWatched,
        LetterboxdWatchlistCount = user.LetterboxdWatchlistCount,
        LetterboxdWatchedCount = user.LetterboxdWatchedCount,
        HasPassword = !string.IsNullOrEmpty(user.PasswordHash),
        TwoFactorEnabled = user.TwoFactor is not null,
        BackupCodesRemaining = user.TwoFactor?.BackupCodeHashes.Count ?? 0,
        PasskeyCount = user.Passkeys.Count,
        PasskeyPromptSnoozedUntil = user.PasskeyPromptSnoozedUntil,
        LinkedProviders = user.Identities.Select(i => i.Provider).ToList(),
        Favorites = FavoriteTitleResponse.ListFrom(user.Favorites),
        Banner = ProfileBannerResponse.From(user),
        BannerPhotoUrl = ProfileBannerResponse.PhotoUrlOf(user),
        CreatedAt = user.CreatedAt
    };
}
