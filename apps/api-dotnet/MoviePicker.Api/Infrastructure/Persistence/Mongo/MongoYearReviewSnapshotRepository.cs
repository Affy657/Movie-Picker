using System.Globalization;
using System.Text.Json;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoYearReviewSnapshotRepository : IYearReviewSnapshotRepository
{
    public const string CollectionName = "year_review_snapshots";

    private readonly TransactionalCollection<YearReviewSnapshotDocument> _collection;

    public MongoYearReviewSnapshotRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<YearReviewSnapshotDocument>(CollectionName);
    }

    public async Task<TReview?> FindAsync<TReview>(YearReviewSnapshotKey key, CancellationToken ct = default)
        where TReview : class
    {
        var id = IdOf(key);
        var stored = await _collection.Find(x => x.Id == id).FirstOrDefaultAsync(ct);
        return stored is null ? null : Read<TReview>(stored);
    }

    public async Task<TReview> KeepFirstAsync<TReview>(YearReviewSnapshot<TReview> snapshot, CancellationToken ct = default)
        where TReview : class
    {
        var id = IdOf(snapshot.Key);
        var firstWins = Builders<YearReviewSnapshotDocument>.Update
            .SetOnInsert(x => x.Subject, SubjectOf(snapshot.Key.Subject))
            .SetOnInsert(x => x.SubjectId, snapshot.Key.SubjectId)
            .SetOnInsert(x => x.Year, snapshot.Key.Year)
            .SetOnInsert(x => x.FilmCount, snapshot.FilmCount)
            .SetOnInsert(x => x.PersonUserIds, snapshot.PersonUserIds.Distinct(StringComparer.Ordinal).ToList())
            .SetOnInsert(x => x.Review, JsonSerializer.Serialize(snapshot.Review, JsonSerializerOptions.Web))
            .SetOnInsert(x => x.FrozenAt, snapshot.FrozenAt.UtcDateTime);
        await _collection.UpdateOneAsync(x => x.Id == id, firstWins, new UpdateOptions { IsUpsert = true }, ct);

        var stored = await _collection.Find(x => x.Id == id).FirstAsync(ct);
        return Read<TReview>(stored);
    }

    public async Task<IReadOnlyDictionary<int, int>> FilmCountsByYearAsync(
        YearReviewSubject subject,
        string subjectId,
        CancellationToken ct = default)
    {
        var name = SubjectOf(subject);
        var stored = await _collection.Find(x => x.Subject == name && x.SubjectId == subjectId).ToListAsync(ct);
        return stored.ToDictionary(x => x.Year, x => x.FilmCount);
    }

    public async Task<IReadOnlySet<string>> ListFrozenSubjectIdsAsync(YearReviewSubject subject, int year, CancellationToken ct = default)
    {
        var name = SubjectOf(subject);
        var stored = await _collection.Find(x => x.Subject == name && x.Year == year).ToListAsync(ct);
        return stored.Select(x => x.SubjectId).ToHashSet(StringComparer.Ordinal);
    }

    public Task DeleteMentioningAsync(string userId, CancellationToken ct = default) =>
        _collection.DeleteManyAsync(x => x.PersonUserIds.Contains(userId), ct);

    public Task DeleteBySubjectAsync(YearReviewSubject subject, string subjectId, CancellationToken ct = default)
    {
        var name = SubjectOf(subject);
        return _collection.DeleteManyAsync(x => x.Subject == name && x.SubjectId == subjectId, ct);
    }

    private static string IdOf(YearReviewSnapshotKey key) =>
        string.Join(':', SubjectOf(key.Subject), key.SubjectId, key.Year.ToString(CultureInfo.InvariantCulture));

    private static string SubjectOf(YearReviewSubject subject) => subject switch
    {
        YearReviewSubject.Personal => "personal",
        _ => "group"
    };

    private static TReview Read<TReview>(YearReviewSnapshotDocument stored) =>
        JsonSerializer.Deserialize<TReview>(stored.Review, JsonSerializerOptions.Web)!;
}
