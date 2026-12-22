using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryPhotoReportRepository : IPhotoReportRepository
{
    private readonly Dictionary<string, PhotoReport> _byId = new(StringComparer.Ordinal);
    private readonly Lock _gate = new();

    public IReadOnlyList<PhotoReport> All
    {
        get
        {
            lock (_gate)
                return _byId.Values.ToList();
        }
    }

    public Task<PhotoReport> RecordAsync(PhotoReportSubmission submission, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var existing = _byId.Values.FirstOrDefault(report => report.PhotoKey == submission.PhotoKey);
            var recorded = existing is null ? Opened(submission) : Reported(existing, submission);
            _byId[recorded.Id] = recorded;
            return Task.FromResult(recorded);
        }
    }

    public Task<PhotoReport?> GetAsync(string id, CancellationToken ct = default)
    {
        lock (_gate)
            return Task.FromResult(_byId.GetValueOrDefault(id));
    }

    public Task<IReadOnlyList<PhotoReport>> ListOpenAsync(PhotoReportCursor? after, int limit, CancellationToken ct = default)
    {
        lock (_gate)
        {
            IReadOnlyList<PhotoReport> page = _byId.Values
                .Where(report => report.Status == PhotoReportStatus.Open && IsAfter(report, after))
                .OrderByDescending(report => report.LastReportedAt)
                .ThenByDescending(report => report.Id, StringComparer.Ordinal)
                .Take(limit)
                .ToList();
            return Task.FromResult(page);
        }
    }

    public Task<bool> SaveDecisionAsync(PhotoReport decided, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_byId.GetValueOrDefault(decided.Id) is not { Status: PhotoReportStatus.Open } current
                || current.ReportCount != decided.ReportCount
                || current.LastReportedAt != decided.LastReportedAt)
                return Task.FromResult(false);
            _byId[decided.Id] = current with
            {
                Status = decided.Status,
                Rule = decided.Rule,
                DecidedAt = decided.DecidedAt,
                NotifiedUserIds = decided.NotifiedUserIds
            };
            return Task.FromResult(true);
        }
    }

    public Task MarkObsoleteAsync(IReadOnlyCollection<string> ids, DateTimeOffset at, CancellationToken ct = default)
    {
        lock (_gate)
        {
            foreach (var id in ids)
            {
                if (_byId.GetValueOrDefault(id) is { Status: PhotoReportStatus.Open } open)
                    _byId[id] = open with { Status = PhotoReportStatus.Obsolete, DecidedAt = at };
            }
            return Task.CompletedTask;
        }
    }

    public Task DeleteForAccountAsync(string userId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            foreach (var report in _byId.Values.ToList())
            {
                var reporters = report.Reporters.Where(reporter => reporter.UserId != userId).ToList();
                if (report.OwnerUserId == userId || reporters.Count == 0)
                {
                    _byId.Remove(report.Id);
                    continue;
                }
                _byId[report.Id] = report with
                {
                    Reporters = reporters,
                    ReportCount = reporters.Count,
                    NotifiedUserIds = report.NotifiedUserIds.Where(id => id != userId).ToList()
                };
            }
            return Task.CompletedTask;
        }
    }

    private static PhotoReport Opened(PhotoReportSubmission submission) => new()
    {
        Id = Guid.NewGuid().ToString("N")[..24],
        OwnerUserId = submission.OwnerUserId,
        Kind = submission.Kind,
        PhotoKey = submission.PhotoKey,
        Reporters = [new PhotoReporter(submission.ReporterUserId, submission.At)],
        FirstReportedAt = submission.At,
        LastReportedAt = submission.At,
        ReportCount = 1,
        Status = PhotoReportStatus.Open
    };

    private static PhotoReport Reported(PhotoReport existing, PhotoReportSubmission submission)
    {
        if (existing.Reporters.Any(reporter => reporter.UserId == submission.ReporterUserId))
            return existing with { LastReportedAt = submission.At };

        var reopened = existing.Status == PhotoReportStatus.Dismissed
            ? existing with { Status = PhotoReportStatus.Open, DecidedAt = null, Rule = null }
            : existing;
        return reopened with
        {
            Reporters = [.. existing.Reporters, new PhotoReporter(submission.ReporterUserId, submission.At)],
            ReportCount = existing.ReportCount + 1,
            LastReportedAt = submission.At
        };
    }

    private static bool IsAfter(PhotoReport report, PhotoReportCursor? cursor) =>
        cursor is null
        || report.LastReportedAt < cursor.LastReportedAt
        || (report.LastReportedAt == cursor.LastReportedAt && string.CompareOrdinal(report.Id, cursor.Id) < 0);
}
