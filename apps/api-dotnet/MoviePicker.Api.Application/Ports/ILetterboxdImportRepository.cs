using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public enum LetterboxdImportKind
{
    Sync,
    Export
}

public enum LetterboxdImportStatus
{
    Running,
    Waiting,
    Succeeded,
    Failed,
    Stopped
}

public enum LetterboxdImportPhase
{
    Reading,
    Importing
}

public sealed record LetterboxdQueuedFilm(
    int RowIndex,
    LetterboxdImportTarget Target,
    string Title,
    string Year,
    string Slug = "",
    int? Rating = null,
    DateOnly? WatchedOn = null,
    int? TmdbId = null,
    bool KeepOnWatchlist = false);

public sealed record LetterboxdListTally(LetterboxdImportTarget Target)
{
    public bool Requested { get; init; } = true;
    public int Added { get; init; }
    public int Removed { get; init; }
    public int AlreadyPresent { get; init; }
    public IReadOnlyList<string> UnmatchedTitles { get; init; } = [];
    public IReadOnlyList<LetterboxdImportRowResponse> PendingChoices { get; init; } = [];
    public IReadOnlyList<string> DepartedSlugs { get; init; } = [];
    public int TotalOnLetterboxd { get; init; }
    public int TotalTruncated { get; init; }
    public bool Partial { get; init; }
    public string? Error { get; init; }
}

public sealed record LetterboxdBackgroundImport
{
    public string Id { get; init; } = string.Empty;
    public string UserId { get; init; } = string.Empty;
    public LetterboxdImportKind Kind { get; init; }
    public bool Automatic { get; init; }
    public string? Username { get; init; }
    public LetterboxdImportStatus Status { get; init; }
    public LetterboxdImportPhase Phase { get; init; }
    public IReadOnlyList<LetterboxdQueuedFilm> Films { get; init; } = [];
    public int Done { get; init; }
    public int Total { get; init; }
    public IReadOnlyList<LetterboxdListTally> Lists { get; init; } = [];
    public int Step { get; init; } = 1;
    public int Attempts { get; init; }
    public DateTimeOffset? LeaseUntil { get; init; }
    public DateTimeOffset? NextAttemptAt { get; init; }
    public string? Error { get; init; }
    public DateTimeOffset StartedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; init; }
    public DateTimeOffset? FinishedAt { get; init; }

    public bool IsActive => Status is LetterboxdImportStatus.Running or LetterboxdImportStatus.Waiting;
}

public interface ILetterboxdImportRepository
{
    Task<LetterboxdBackgroundImport?> AddAsync(LetterboxdBackgroundImport import, CancellationToken ct = default);

    Task<IReadOnlyList<LetterboxdBackgroundImport>> ListProgressByUserIdAsync(string userId, CancellationToken ct = default);

    Task<LetterboxdBackgroundImport?> GetProgressAsync(string id, CancellationToken ct = default);

    Task<LetterboxdBackgroundImport?> ClaimStepAsync(
        string id,
        int step,
        DateTimeOffset now,
        DateTimeOffset leaseUntil,
        CancellationToken ct = default);

    Task<bool> SaveQueueAsync(LetterboxdBackgroundImport import, DateTimeOffset heldLease, CancellationToken ct = default);

    Task<bool> SaveProgressAsync(LetterboxdBackgroundImport import, DateTimeOffset heldLease, CancellationToken ct = default);

    Task RemovePendingChoicesAsync(
        string userId,
        LetterboxdImportKind kind,
        IReadOnlyCollection<int> rowIndexes,
        CancellationToken ct = default);

    Task<bool> RemoveAsync(string id, CancellationToken ct = default);

    Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default);
}
