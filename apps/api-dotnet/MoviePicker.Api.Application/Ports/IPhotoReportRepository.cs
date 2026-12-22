using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.Ports;

public sealed record PhotoReportCursor(DateTimeOffset LastReportedAt, string Id);

public interface IPhotoReportRepository
{
    Task<PhotoReport> RecordAsync(PhotoReportSubmission submission, CancellationToken ct = default);
    Task<PhotoReport?> GetAsync(string id, CancellationToken ct = default);
    Task<IReadOnlyList<PhotoReport>> ListOpenAsync(PhotoReportCursor? after, int limit, CancellationToken ct = default);
    Task<bool> SaveDecisionAsync(PhotoReport decided, CancellationToken ct = default);
    Task MarkObsoleteAsync(IReadOnlyCollection<string> ids, DateTimeOffset at, CancellationToken ct = default);
    Task DeleteForAccountAsync(string userId, CancellationToken ct = default);
}
