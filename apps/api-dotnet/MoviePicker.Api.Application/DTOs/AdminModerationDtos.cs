using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.DTOs;

public sealed class AdminPhotoReportsResponse
{
    public IReadOnlyList<AdminPhotoReportResponse> Items { get; init; } = [];
}

public sealed class AdminPhotoReportResponse
{
    public string Id { get; init; } = string.Empty;
    public string Photo { get; init; } = string.Empty;
    public string OwnerId { get; init; } = string.Empty;
    public string OwnerHandle { get; init; } = string.Empty;
    public string OwnerDisplayName { get; init; } = string.Empty;
    public string ImagePath { get; init; } = string.Empty;
    public int ReportCount { get; init; }
    public DateTimeOffset FirstReportedAt { get; init; }
    public DateTimeOffset LastReportedAt { get; init; }

    public static AdminPhotoReportResponse From(PhotoReport report, User owner) => new()
    {
        Id = report.Id,
        Photo = ReportedPhotos.CodeOf(report.Kind),
        OwnerId = owner.Id,
        OwnerHandle = owner.Handle,
        OwnerDisplayName = owner.DisplayName,
        ImagePath = ReportedPhotos.ImagePathOf(report.Kind, report.PhotoKey),
        ReportCount = report.ReportCount,
        FirstReportedAt = report.FirstReportedAt,
        LastReportedAt = report.LastReportedAt
    };
}

public static class AdminModerationNote
{
    public const int MaxLength = 300;
}

public sealed class AdminRemovePhotoRequest
{
    [Required]
    [AllowedValues(
        ModerationRules.ViolentSexualHateful,
        ModerationRules.PersonWithoutConsent,
        ModerationRules.Impersonation,
        ModerationRules.Illegal)]
    public string Rule { get; init; } = string.Empty;

    [StringLength(AdminModerationNote.MaxLength)]
    public string? Note { get; init; }
}

public sealed class AdminDismissPhotoReportRequest
{
    [StringLength(AdminModerationNote.MaxLength)]
    public string? Note { get; init; }
}

public sealed class AdminSuspendAccountRequest
{
    [Required]
    [AllowedValues(
        ModerationRules.ViolentSexualHateful,
        ModerationRules.PersonWithoutConsent,
        ModerationRules.Impersonation,
        ModerationRules.Illegal,
        ModerationRules.SpamOrBot)]
    public string Rule { get; init; } = string.Empty;

    [StringLength(AdminModerationNote.MaxLength)]
    public string? Note { get; init; }
}

public sealed class AdminReactivateAccountRequest
{
    [StringLength(AdminModerationNote.MaxLength)]
    public string? Note { get; init; }
}
