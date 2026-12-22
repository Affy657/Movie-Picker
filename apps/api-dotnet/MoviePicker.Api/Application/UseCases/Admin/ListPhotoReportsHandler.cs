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

    public ListPhotoReportsHandler(IPhotoReportRepository reports, IUserRepository users)
    {
        _reports = reports;
        _users = users;
    }

    public async Task<AdminPhotoReportsResponse> HandleAsync(CancellationToken ct = default)
    {
        var shown = new List<AdminPhotoReportResponse>();
        PhotoReportCursor? after = null;
        for (var batch = 0; batch < MaxBatches && shown.Count < MaxItems; batch++)
        {
            var reports = await _reports.ListOpenAsync(after, BatchSize, ct);
            shown.AddRange(await StillShownAsync(reports, ct));
            if (reports.Count < BatchSize)
                break;
            after = new PhotoReportCursor(reports[^1].LastReportedAt, reports[^1].Id);
        }
        return new AdminPhotoReportsResponse { Items = shown.Take(MaxItems).ToList() };
    }

    private async Task<IEnumerable<AdminPhotoReportResponse>> StillShownAsync(IReadOnlyList<PhotoReport> reports, CancellationToken ct)
    {
        if (reports.Count == 0)
            return [];
        var owners = (await _users.ListByIdsAsync([.. reports.Select(report => report.OwnerUserId).Distinct()], ct))
            .ToDictionary(owner => owner.Id, StringComparer.Ordinal);
        return reports
            .Where(report => owners.TryGetValue(report.OwnerUserId, out var owner) && IsShown(report, owner))
            .Select(report => AdminPhotoReportResponse.From(report, owners[report.OwnerUserId]));
    }

    private static bool IsShown(PhotoReport report, User owner) =>
        ReportedPhotos.ShownKeyOf(owner, report.Kind) == report.PhotoKey;
}
