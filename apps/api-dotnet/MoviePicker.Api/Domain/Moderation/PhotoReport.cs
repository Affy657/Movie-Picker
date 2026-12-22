using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Domain.Moderation;

public enum ReportedPhotoKind
{
    Avatar,
    Banner
}

public enum PhotoReportStatus
{
    Open,
    Removed,
    Dismissed,
    Obsolete
}

public sealed record PhotoReporter(string UserId, DateTimeOffset FirstReportedAt);

public sealed record PhotoReportSubmission(
    string OwnerUserId,
    ReportedPhotoKind Kind,
    string PhotoKey,
    string ReporterUserId,
    DateTimeOffset At);

public sealed record PhotoReportDecision(PhotoReport Decided, IReadOnlyList<PhotoReporter> ReportersToTell);

public sealed record PhotoReport
{
    public static readonly TimeSpan Retention = TimeSpan.FromDays(400);

    public string Id { get; init; } = string.Empty;
    public string OwnerUserId { get; init; } = string.Empty;
    public ReportedPhotoKind Kind { get; init; }
    public string PhotoKey { get; init; } = string.Empty;
    public IReadOnlyList<PhotoReporter> Reporters { get; init; } = [];
    public DateTimeOffset FirstReportedAt { get; init; }
    public DateTimeOffset LastReportedAt { get; init; }
    public int ReportCount { get; init; }
    public PhotoReportStatus Status { get; init; }
    public DateTimeOffset? DecidedAt { get; init; }
    public ModerationRule? Rule { get; init; }
    public IReadOnlyList<string> NotifiedUserIds { get; init; } = [];

    public IReadOnlyList<PhotoReporter> ReportersToTell() =>
        Reporters.Where(reporter => !NotifiedUserIds.Contains(reporter.UserId, StringComparer.Ordinal)).ToList();

    public bool WasOpenedBy(PhotoReportSubmission submission) =>
        Status == PhotoReportStatus.Open
        && ReportersToTell() is [var opener]
        && opener.UserId == submission.ReporterUserId
        && opener.FirstReportedAt.ToUnixTimeMilliseconds() == submission.At.ToUnixTimeMilliseconds();

    public DateTimeOffset FirstReportOf(string userId) =>
        Reporters.FirstOrDefault(reporter => reporter.UserId == userId)?.FirstReportedAt ?? FirstReportedAt;

    public PhotoReport Decided(PhotoReportStatus status, ModerationRule? rule, DateTimeOffset at) =>
        this with
        {
            Status = status,
            Rule = rule,
            DecidedAt = at,
            NotifiedUserIds = NotifiedUserIds.Union(Reporters.Select(reporter => reporter.UserId), StringComparer.Ordinal).ToList()
        };
}

public static class ReportedPhotos
{
    public const string Avatar = "avatar";
    public const string Banner = "banner";

    private const string AvatarImagePath = "/api/v1/avatars/";
    private const string BannerImagePath = "/api/v1/banners/";

    public static string CodeOf(ReportedPhotoKind kind) => kind == ReportedPhotoKind.Banner ? Banner : Avatar;

    public static ReportedPhotoKind? Parse(string? code) => code switch
    {
        Avatar => ReportedPhotoKind.Avatar,
        Banner => ReportedPhotoKind.Banner,
        _ => null
    };

    public static string ImagePathOf(ReportedPhotoKind kind, string key) =>
        (kind == ReportedPhotoKind.Banner ? BannerImagePath : AvatarImagePath) + key;

    public static string? ShownKeyOf(User owner, ReportedPhotoKind kind) => kind switch
    {
        ReportedPhotoKind.Avatar when owner.AvatarPhoto is { IsActive: true } avatar => avatar.Key,
        ReportedPhotoKind.Banner when owner is { Banner.Source: ProfileBannerSource.Photo, BannerPhoto: { } banner } => banner.Key,
        _ => null
    };

    public static string? StoredKeyOf(User owner, ReportedPhotoKind kind) =>
        kind == ReportedPhotoKind.Banner ? owner.BannerPhoto?.Key : owner.AvatarPhoto?.Key;
}
