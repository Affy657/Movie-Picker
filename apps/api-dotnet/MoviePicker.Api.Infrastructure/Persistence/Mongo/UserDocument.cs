using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class UserDocument
{
    public const string EmailElement = "email";
    public const string EmailSealedElement = "emailSealed";
    public const string EmailFingerprintElement = "emailFingerprint";
    public const string PendingEmailElement = "pendingEmail";
    public const string PendingEmailSealedElement = "pendingEmailSealed";
    public const string IdentitiesElement = "identities";
    public const string LetterboxdListSyncsElement = "letterboxdListSyncs";
    public const string GuestExpiresAtElement = "guestExpiresAt";
    public const string GuestReturnTokenHashElement = "guestReturnTokenHash";

    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement(EmailElement)]
    [BsonIgnoreIfNull]
    public string? Email { get; set; }

    [BsonElement(EmailSealedElement)]
    [BsonIgnoreIfNull]
    public byte[]? EmailSealed { get; set; }

    [BsonElement(EmailFingerprintElement)]
    [BsonIgnoreIfNull]
    public string? EmailFingerprint { get; set; }

    [BsonElement("emailVerifiedAt")]
    [BsonIgnoreIfNull]
    public DateTime? EmailVerifiedAt { get; set; }

    [BsonElement(PendingEmailElement)]
    [BsonIgnoreIfNull]
    public string? PendingEmail { get; set; }

    [BsonElement(PendingEmailSealedElement)]
    [BsonIgnoreIfNull]
    public byte[]? PendingEmailSealed { get; set; }

    [BsonElement("passwordHash")]
    public string PasswordHash { get; set; } = string.Empty;

    [BsonElement("displayName")]
    public string DisplayName { get; set; } = string.Empty;

    [BsonElement(IdentitiesElement)]
    [BsonIgnoreIfNull]
    public List<UserIdentityDocument>? Identities { get; set; }

    [BsonElement("unlinkedIdentities")]
    [BsonIgnoreIfNull]
    public List<UnlinkedIdentityDocument>? UnlinkedIdentities { get; set; }

    [BsonElement("twoFactor")]
    [BsonIgnoreIfNull]
    public TwoFactorDocument? TwoFactor { get; set; }

    [BsonElement("passkeys")]
    [BsonIgnoreIfNull]
    public List<PasskeyDocument>? Passkeys { get; set; }

    [BsonElement("passkeyUserHandle")]
    [BsonIgnoreIfNull]
    public string? PasskeyUserHandle { get; set; }

    [BsonElement("passkeyPromptSnoozedUntil")]
    [BsonIgnoreIfNull]
    public DateTime? PasskeyPromptSnoozedUntil { get; set; }

    [BsonElement("handle")]
    [BsonIgnoreIfNull]
    public string? Handle { get; set; }

    [BsonElement("bio")]
    [BsonIgnoreIfNull]
    public string? Bio { get; set; }

    [BsonElement("isProfilePublic")]
    [BsonIgnoreIfNull]
    public bool? IsProfilePublic { get; set; }

    [BsonElement("isWatchlistPublic")]
    [BsonIgnoreIfNull]
    public bool? IsWatchlistPublic { get; set; }

    [BsonElement("isWatchedPublic")]
    [BsonIgnoreIfNull]
    public bool? IsWatchedPublic { get; set; }

    [BsonElement("uiTheme")]
    public string UiTheme { get; set; } = "system";

    [BsonElement("accentColor")]
    [BsonIgnoreIfNull]
    public string? AccentColor { get; set; }

    [BsonElement("avatarFrame")]
    [BsonIgnoreIfNull]
    public string? AvatarFrame { get; set; }

    [BsonElement("ratingScale")]
    public string RatingScale { get; set; } = "five";

    [BsonElement("dimWatched")]
    [BsonIgnoreIfDefault]
    public bool DimWatched { get; set; }

    [BsonElement("hiddenTriggerWarnings")]
    [BsonIgnoreIfNull]
    public List<string>? HiddenTriggerWarnings { get; set; }

    [BsonElement("avatarId")]
    [BsonIgnoreIfNull]
    public string? AvatarId { get; set; }

    [BsonElement("avatarPhoto")]
    [BsonIgnoreIfNull]
    public AvatarPhotoDocument? AvatarPhoto { get; set; }

    [BsonElement("banner")]
    [BsonIgnoreIfNull]
    public ProfileBannerDocument? Banner { get; set; }

    [BsonElement("bannerPhoto")]
    [BsonIgnoreIfNull]
    public BannerPhotoDocument? BannerPhoto { get; set; }

    [BsonElement("notifyOnParticipantJoined")]
    [BsonIgnoreIfNull]
    public bool? NotifyOnParticipantJoined { get; set; }

    [BsonElement("notifyEventReminder")]
    [BsonIgnoreIfNull]
    public bool? NotifyEventReminder { get; set; }

    [BsonElement("notifyOnMovieAdded")]
    [BsonIgnoreIfNull]
    public bool? NotifyOnMovieAdded { get; set; }

    [BsonElement("notifyOnMoviePicked")]
    [BsonIgnoreIfNull]
    public bool? NotifyOnMoviePicked { get; set; }

    [BsonElement("notifyOnEventDeleted")]
    [BsonIgnoreIfNull]
    public bool? NotifyOnEventDeleted { get; set; }

    [BsonElement("notifyOnNewFollower")]
    [BsonIgnoreIfNull]
    public bool? NotifyOnNewFollower { get; set; }

    [BsonElement("supporterSince")]
    [BsonIgnoreIfNull]
    public DateTime? SupporterSince { get; set; }

    [BsonElement("letterboxdUsername")]
    [BsonIgnoreIfNull]
    public string? LetterboxdUsername { get; set; }

    [BsonElement("letterboxdLastSyncAt")]
    [BsonIgnoreIfNull]
    public DateTime? LetterboxdLastSyncAt { get; set; }

    [BsonElement("letterboxdLastSyncError")]
    [BsonIgnoreIfNull]
    public string? LetterboxdLastSyncError { get; set; }

    [BsonElement(LetterboxdListSyncsElement)]
    [BsonIgnoreIfNull]
    public Dictionary<string, LetterboxdListSyncDocument>? LetterboxdListSyncs { get; set; }

    [BsonElement("letterboxdPendingReconciliationCount")]
    [BsonIgnoreIfDefault]
    public int LetterboxdPendingReconciliationCount { get; set; }

    [BsonElement("letterboxdPendingChoiceKeys")]
    [BsonIgnoreIfNull]
    public List<string>? LetterboxdPendingChoiceKeys { get; set; }

    [BsonElement("letterboxdSyncWatchlist")]
    [BsonIgnoreIfNull]
    public bool? LetterboxdSyncWatchlist { get; set; }

    [BsonElement("letterboxdSyncWatched")]
    [BsonIgnoreIfNull]
    public bool? LetterboxdSyncWatched { get; set; }

    [BsonElement("letterboxdWatchlistCount")]
    [BsonIgnoreIfDefault]
    public int LetterboxdWatchlistCount { get; set; }

    [BsonElement("letterboxdWatchedCount")]
    [BsonIgnoreIfDefault]
    public int LetterboxdWatchedCount { get; set; }

    [BsonElement("popcornBest")]
    [BsonIgnoreIfDefault]
    public int PopcornBest { get; set; }

    [BsonElement("popcornWeek")]
    [BsonIgnoreIfNull]
    public string? PopcornWeek { get; set; }

    [BsonElement("popcornWeekBest")]
    [BsonIgnoreIfDefault]
    public int PopcornWeekBest { get; set; }

    [BsonElement(GuestExpiresAtElement)]
    [BsonIgnoreIfNull]
    public DateTime? GuestExpiresAt { get; set; }

    [BsonElement(GuestReturnTokenHashElement)]
    [BsonIgnoreIfNull]
    public string? GuestReturnTokenHash { get; set; }

    [BsonElement("suspension")]
    [BsonIgnoreIfNull]
    public AccountSuspensionDocument? Suspension { get; set; }

    [BsonElement("notificationPreferences")]
    [BsonIgnoreIfNull]
    public List<NotificationPreferenceEntryDocument>? NotificationPreferences { get; set; }

    [BsonElement("eventTemplates")]
    [BsonIgnoreIfNull]
    public List<EventTemplateDocument>? EventTemplates { get; set; }

    [BsonElement("favorites")]
    [BsonIgnoreIfNull]
    public List<FavoriteTitleDocument>? Favorites { get; set; }

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }

    [BsonElement("version")]
    public long Version { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class AccountSuspensionDocument
{
    [BsonElement("since")]
    public DateTime Since { get; set; }

    [BsonElement("rule")]
    [BsonIgnoreIfNull]
    public string? Rule { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class EventTemplateDocument
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    [BsonElement("config")]
    public EventConfigDocument Config { get; set; } = new();

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class FavoriteTitleDocument
{
    [BsonElement("tmdbId")]
    public int TmdbId { get; set; }

    [BsonElement("mediaType")]
    public string MediaType { get; set; } = "movie";

    [BsonElement("title")]
    public string Title { get; set; } = string.Empty;

    [BsonElement("year")]
    public string Year { get; set; } = string.Empty;

    [BsonElement("posterPath")]
    [BsonIgnoreIfNull]
    public string? PosterPath { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class LetterboxdListSyncDocument
{
    [BsonElement("at")]
    public DateTime At { get; set; }

    [BsonElement("error")]
    [BsonIgnoreIfNull]
    public string? Error { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class UserIdentityDocument
{
    [BsonElement("provider")]
    public string Provider { get; set; } = string.Empty;

    [BsonElement("subject")]
    public string Subject { get; set; } = string.Empty;

    [BsonElement(UserDocument.EmailElement)]
    public string Email { get; set; } = string.Empty;

    [BsonElement(UserDocument.EmailSealedElement)]
    [BsonIgnoreIfNull]
    public byte[]? EmailSealed { get; set; }

    [BsonElement("linkedAt")]
    public DateTime LinkedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class UnlinkedIdentityDocument
{
    [BsonElement("provider")]
    public string Provider { get; set; } = string.Empty;

    [BsonElement("subject")]
    public string Subject { get; set; } = string.Empty;

    [BsonElement("unlinkedAt")]
    public DateTime UnlinkedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class NotificationPreferenceEntryDocument
{
    [BsonElement("type")]
    public int Type { get; set; }

    [BsonElement("enabled")]
    public bool Enabled { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class ProfileBannerDocument
{
    [BsonElement("source")]
    public string Source { get; set; } = string.Empty;

    [BsonElement("tmdbId")]
    [BsonIgnoreIfNull]
    public int? TmdbId { get; set; }

    [BsonElement("title")]
    [BsonIgnoreIfNull]
    public string? Title { get; set; }

    [BsonElement("imagePath")]
    [BsonIgnoreIfNull]
    public string? ImagePath { get; set; }

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class BannerPhotoDocument
{
    [BsonElement("key")]
    public string Key { get; set; } = string.Empty;

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class AvatarPhotoDocument
{
    [BsonElement("key")]
    public string Key { get; set; } = string.Empty;

    [BsonElement("isActive")]
    public bool IsActive { get; set; }

    [BsonElement("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}

[BsonIgnoreExtraElements]
public sealed class TwoFactorDocument
{
    [BsonElement("secret")]
    public string ProtectedSecret { get; set; } = string.Empty;

    [BsonElement("enabledAt")]
    public DateTime EnabledAt { get; set; }

    [BsonElement("lastUsedStep")]
    public long LastUsedStep { get; set; }

    [BsonElement("backupCodeHashes")]
    public List<string> BackupCodeHashes { get; set; } = [];
}

[BsonIgnoreExtraElements]
public sealed class PasskeyDocument
{
    [BsonElement("id")]
    public string Id { get; set; } = string.Empty;

    [BsonElement("credentialId")]
    public string CredentialId { get; set; } = string.Empty;

    [BsonElement("publicKey")]
    public byte[] PublicKey { get; set; } = [];

    [BsonElement("signCount")]
    public long SignCount { get; set; }

    [BsonElement("aaguid")]
    public string Aaguid { get; set; } = string.Empty;

    [BsonElement("name")]
    [BsonIgnoreIfNull]
    public string? Name { get; set; }

    [BsonElement("browser")]
    [BsonIgnoreIfNull]
    public string? Browser { get; set; }

    [BsonElement("operatingSystem")]
    [BsonIgnoreIfNull]
    public string? OperatingSystem { get; set; }

    [BsonElement("transports")]
    public List<string> Transports { get; set; } = [];

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("lastUsedAt")]
    [BsonIgnoreIfNull]
    public DateTime? LastUsedAt { get; set; }
}
