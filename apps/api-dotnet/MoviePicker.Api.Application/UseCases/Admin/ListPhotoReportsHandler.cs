using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IListPhotoReportsHandler
{
    Task<AdminPhotoReportsResponse> HandleAsync(CancellationToken ct = default);
}

public sealed class ListPhotoReportsHandler : IListPhotoReportsHandler
{
    public const int MaxItems = 50;
    public const int BatchSize = 100;
    public const int MaxBatches = 10;

    private readonly IPhotoReportRepository _reports;
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;

    public ListPhotoReportsHandler(IPhotoReportRepository reports, IUserRepository users, TimeProvider clock)
    {
        _reports = reports;
        _users = users;
        _clock = clock;
    }

    public async Task<AdminPhotoReportsResponse> HandleAsync(CancellationToken ct = default)
    {
        var shown = new List<AdminPhotoReportResponse>();
        PhotoReportCursor? after = null;
        var batches = 0;
        while (batches < MaxBatches && shown.Count < MaxItems)
        {
            var reports = await _reports.ListOpenAsync(after, BatchSize, ct);
            var scan = await ScanAsync(reports, ct);
            shown.AddRange(scan.Shown);
            if (reports.Count < BatchSize)
                break;
            if (scan.ObsoleteCount < reports.Count)
                batches++;
            after = new PhotoReportCursor(reports[^1].LastReportedAt, reports[^1].Id);
        }
        return new AdminPhotoReportsResponse { Items = shown.Take(MaxItems).ToList() };
    }

    private sealed record BatchScan(IReadOnlyList<AdminPhotoReportResponse> Shown, int ObsoleteCount);

    private async Task<BatchScan> ScanAsync(IReadOnlyList<PhotoReport> reports, CancellationToken ct)
    {
        if (reports.Count == 0)
            return new BatchScan([], 0);
        var owners = (await _users.ListByIdsAsync([.. reports.Select(report => report.OwnerUserId).Distinct()], ct))
            .ToDictionary(owner => owner.Id, StringComparer.Ordinal);
        var obsolete = reports
            .Where(report => owners.TryGetValue(report.OwnerUserId, out var owner) && IsGone(report, owner))
            .Select(report => report.Id)
            .ToList();
        if (obsolete.Count > 0)
            await _reports.MarkObsoleteAsync(obsolete, _clock.GetUtcNow(), ct);
        var shown = reports
            .Where(report => owners.TryGetValue(report.OwnerUserId, out var owner) && IsShown(report, owner))
            .Select(report => AdminPhotoReportResponse.From(report, owners[report.OwnerUserId]))
            .ToList();
        return new BatchScan(shown, obsolete.Count);
    }

    private static bool IsShown(PhotoReport report, User owner) =>
        ReportedPhotos.ShownKeyOf(owner, report.Kind) == report.PhotoKey;

    private static bool IsGone(PhotoReport report, User owner) =>
        ReportedPhotos.StoredKeyOf(owner, report.Kind) != report.PhotoKey;
}
