using System.Collections.Concurrent;
using System.Text.Json;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryYearReviewSnapshotRepository : IYearReviewSnapshotRepository
{
    private sealed record Stored(YearReviewSnapshotKey Key, string Review, int FilmCount, IReadOnlyCollection<string> PersonUserIds);

    private readonly ConcurrentDictionary<YearReviewSnapshotKey, Stored> _byKey = new();

    public Task<TReview?> FindAsync<TReview>(YearReviewSnapshotKey key, CancellationToken ct = default)
        where TReview : class =>
        Task.FromResult(_byKey.TryGetValue(key, out var stored) ? Read<TReview>(stored) : null);

    public Task<TReview> KeepFirstAsync<TReview>(YearReviewSnapshot<TReview> snapshot, CancellationToken ct = default)
        where TReview : class
    {
        var stored = _byKey.GetOrAdd(snapshot.Key, key => new Stored(
            key,
            JsonSerializer.Serialize(snapshot.Review, JsonSerializerOptions.Web),
            snapshot.FilmCount,
            [.. snapshot.PersonUserIds]));
        return Task.FromResult(Read<TReview>(stored));
    }

    public Task<IReadOnlyDictionary<int, int>> FilmCountsByYearAsync(
        YearReviewSubject subject,
        string subjectId,
        CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyDictionary<int, int>>(_byKey.Values
            .Where(stored => stored.Key.Subject == subject && stored.Key.SubjectId == subjectId)
            .ToDictionary(stored => stored.Key.Year, stored => stored.FilmCount));

    public Task<IReadOnlySet<string>> ListFrozenSubjectIdsAsync(YearReviewSubject subject, int year, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlySet<string>>(_byKey.Keys
            .Where(key => key.Subject == subject && key.Year == year)
            .Select(key => key.SubjectId)
            .ToHashSet(StringComparer.Ordinal));

    public Task DeleteMentioningAsync(string userId, CancellationToken ct = default)
    {
        foreach (var stored in _byKey.Values.Where(stored => stored.PersonUserIds.Contains(userId, StringComparer.Ordinal)))
            _byKey.TryRemove(stored.Key, out _);
        return Task.CompletedTask;
    }

    public Task DeleteBySubjectAsync(YearReviewSubject subject, string subjectId, CancellationToken ct = default)
    {
        foreach (var key in _byKey.Keys.Where(key => key.Subject == subject && key.SubjectId == subjectId))
            _byKey.TryRemove(key, out _);
        return Task.CompletedTask;
    }

    private static TReview Read<TReview>(Stored stored) =>
        JsonSerializer.Deserialize<TReview>(stored.Review, JsonSerializerOptions.Web)!;
}
