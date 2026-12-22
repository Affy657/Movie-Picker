using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.TriggerWarnings;

namespace MoviePicker.Api.Application.UseCases.Auth;

public sealed class PatchUserProfileHandler : IPatchUserProfileHandler
{
    private readonly IUserRepository _users;
    private readonly IUserNotificationRepository _notifications;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IUsageRecorder _usage;
    private readonly TimeProvider _clock;

    public PatchUserProfileHandler(
        IUserRepository users,
        IUserNotificationRepository notifications,
        IUnitOfWork unitOfWork,
        IUsageRecorder usage,
        TimeProvider clock)
    {
        _users = users;
        _notifications = notifications;
        _unitOfWork = unitOfWork;
        _usage = usage;
        _clock = clock;
    }

    public async Task<UserProfileResponse> HandleAsync(
        string userId,
        PatchUserProfileRequest request,
        CancellationToken ct = default)
    {
        var user = await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();

        var nothingToUpdate = request.DisplayName is null
            && request.UiTheme is null
            && request.AccentColor is null
            && request.RatingScale is null
            && request.DimWatched is null
            && request.HiddenTriggerWarnings is null
            && request.AvatarId is null
            && request.UseAvatarPhoto is null
            && request.Handle is null
            && request.Bio is null
            && request.IsProfilePublic is null
            && request.IsWatchlistPublic is null
            && request.IsWatchedPublic is null
            && request.LetterboxdUsername is null
            && request.LetterboxdSyncWatchlist is null
            && request.LetterboxdSyncWatched is null;

        if (nothingToUpdate)
            return UserProfileMapping.ToResponse(user);

        var updated = await ApplyRequestAsync(user, request, ct);

        User saved;
        try
        {
            saved = string.Equals(updated.Handle, user.Handle, StringComparison.Ordinal)
                ? await _users.UpdateAsync(updated, ct)
                : await SaveWithNewHandleAsync(updated, user.Handle, ct);
        }
        catch (ConflictException ex) when (ex.Reason == ErrorCodes.HandleTaken)
        {
            throw Errors.HandleTaken();
        }
        await CountLetterboxdLinkAsync(user, saved, ct);
        return UserProfileMapping.ToResponse(saved);
    }

    private async Task CountLetterboxdLinkAsync(User before, User after, CancellationToken ct)
    {
        if (string.Equals(before.LetterboxdUsername, after.LetterboxdUsername, StringComparison.OrdinalIgnoreCase))
            return;
        await _usage.RecordAsync(UsageCount.LetterboxdLinked(after.LetterboxdUsername is not null), ct);
    }

    private async Task<User> SaveWithNewHandleAsync(User updated, string previousHandle, CancellationToken ct)
    {
        var saved = updated;
        await _unitOfWork.ExecuteAsync(
            async token =>
            {
                saved = await _users.UpdateAsync(updated, token);
                await _notifications.RenameActorHandleAsync(previousHandle, saved.Handle, token);
            },
            ct);
        return saved;
    }

    private async Task<User> ApplyRequestAsync(User user, PatchUserProfileRequest request, CancellationToken ct)
    {
        var displayName = user.DisplayName;
        if (request.DisplayName is not null)
        {
            var err = AuthInputValidation.ValidateDisplayName(request.DisplayName);
            if (err is not null)
                throw err;
            displayName = AuthInputValidation.CleanDisplayName(request.DisplayName);
        }

        var theme = user.UiTheme;
        if (request.UiTheme is not null)
            theme = ParseEnum(request.UiTheme, UiThemePreference.System);

        var accent = user.AccentColor;
        if (request.AccentColor is not null)
            accent = AccentColors.Parse(request.AccentColor);

        var ratingScale = user.RatingScale;
        if (request.RatingScale is not null)
            ratingScale = ParseEnum(request.RatingScale, RatingScale.Five);

        var avatarId = request.AvatarId ?? user.AvatarId;
        var avatarPhoto = ApplyAvatarPhoto(user.AvatarPhoto, request);

        var handle = user.Handle;
        if (request.Handle is not null)
            handle = await ResolveHandleAsync(request.Handle, user, ct);

        var bio = ApplyBio(user.Bio, request.Bio);
        var isProfilePublic = request.IsProfilePublic ?? user.IsProfilePublic;
        var isWatchlistPublic = request.IsWatchlistPublic ?? user.IsWatchlistPublic;
        var letterboxdUsername = ApplyLetterboxdUsername(user.LetterboxdUsername, request.LetterboxdUsername);

        var letterboxdChanged = !string.Equals(
            letterboxdUsername,
            user.LetterboxdUsername,
            StringComparison.OrdinalIgnoreCase);

        return user with
        {
            DisplayName = displayName,
            UiTheme = theme,
            AccentColor = accent,
            RatingScale = ratingScale,
            DimWatched = request.DimWatched ?? user.DimWatched,
            HiddenTriggerWarnings = request.HiddenTriggerWarnings is { } hidden ? NormalizeHidden(hidden) : user.HiddenTriggerWarnings,
            AvatarId = avatarId,
            AvatarPhoto = avatarPhoto,
            Handle = handle,
            Bio = bio,
            IsProfilePublic = isProfilePublic,
            IsWatchlistPublic = isWatchlistPublic,
            IsWatchedPublic = request.IsWatchedPublic ?? user.IsWatchedPublic,
            LetterboxdUsername = letterboxdUsername,
            LetterboxdLastSyncAt = letterboxdChanged ? null : user.LetterboxdLastSyncAt,
            LetterboxdLastSyncError = letterboxdChanged ? null : user.LetterboxdLastSyncError,
            LetterboxdListSyncs = letterboxdChanged ? new Dictionary<LetterboxdImportTarget, LetterboxdListSync>() : user.LetterboxdListSyncs,
            LetterboxdPendingReconciliationCount = letterboxdChanged ? 0 : user.LetterboxdPendingReconciliationCount,
            LetterboxdPendingChoiceKeys = letterboxdChanged ? null : user.LetterboxdPendingChoiceKeys,
            LetterboxdSyncWatchlist = request.LetterboxdSyncWatchlist ?? user.LetterboxdSyncWatchlist,
            LetterboxdSyncWatched = request.LetterboxdSyncWatched ?? user.LetterboxdSyncWatched,
            UpdatedAt = _clock.GetUtcNow()
        };
    }

    private async Task<string> ResolveHandleAsync(string requested, User user, CancellationToken ct)
    {
        var normalized = HandlePolicy.Normalize(requested);
        if (string.Equals(normalized, user.Handle, StringComparison.Ordinal))
            return user.Handle;

        var err = HandlePolicy.Validate(normalized);
        if (err is not null)
            throw err;

        var existing = await _users.GetByHandleAsync(normalized, ct);
        if (existing is not null && existing.Id != user.Id)
            throw Errors.HandleTaken();

        return normalized;
    }

    private static AvatarPhoto? ApplyAvatarPhoto(AvatarPhoto? current, PatchUserProfileRequest request)
    {
        if (request.UseAvatarPhoto == true)
            return (current ?? throw Errors.AvatarPhotoNotFound()) with { IsActive = true };
        if (request.UseAvatarPhoto == false || request.AvatarId is not null)
            return current is null ? null : current with { IsActive = false };
        return current;
    }

    private static List<TriggerWarning> NormalizeHidden(IEnumerable<TriggerWarning> hidden)
    {
        var chosen = hidden.ToHashSet();
        return Enum.GetValues<TriggerWarning>().Where(chosen.Contains).ToList();
    }

    private static T ParseEnum<T>(string raw, T defaultValue) where T : struct, Enum =>
        EnumNames.TryParse<T>(raw, out var result) ? result : defaultValue;

    private static string? ApplyBio(string? current, string? requested)
    {
        if (requested is null)
            return current;
        var bioErr = HandlePolicy.ValidateBio(requested);
        if (bioErr is not null)
            throw bioErr;
        var trimmed = requested.Trim();
        return trimmed.Length == 0 ? null : trimmed;
    }

    private static string? ApplyLetterboxdUsername(string? current, string? requested)
    {
        if (requested is null)
            return current;
        var trimmed = requested.Trim();
        if (trimmed.Length > 0 && !IsValidLetterboxdUsername(trimmed))
            throw Errors.LetterboxdUsernameInvalid();
        return trimmed.Length == 0 ? null : trimmed;
    }

    private static bool IsValidLetterboxdUsername(string username) =>
        username.Length <= 40 && username.All(c => char.IsAsciiLetterOrDigit(c) || c == '_');
}
