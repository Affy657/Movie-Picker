namespace MoviePicker.Api.Application.Ports;

public enum YearReviewSubject
{
    Personal,
    Group
}

public sealed record YearReviewSnapshotKey(YearReviewSubject Subject, string SubjectId, int Year);

public sealed record YearReviewSnapshot<TReview>(
    YearReviewSnapshotKey Key,
    TReview Review,
    int FilmCount,
    IReadOnlyCollection<string> PersonUserIds,
    DateTimeOffset FrozenAt)
    where TReview : class;

public interface IYearReviewSnapshotRepository
{
    Task<TReview?> FindAsync<TReview>(YearReviewSnapshotKey key, CancellationToken ct = default)
        where TReview : class;

    Task<TReview> KeepFirstAsync<TReview>(YearReviewSnapshot<TReview> snapshot, CancellationToken ct = default)
        where TReview : class;

    Task<IReadOnlyDictionary<int, int>> FilmCountsByYearAsync(
        YearReviewSubject subject,
        string subjectId,
        CancellationToken ct = default);

    Task<IReadOnlySet<string>> ListFrozenSubjectIdsAsync(
        YearReviewSubject subject,
        int year,
        CancellationToken ct = default);

    Task DeleteMentioningAsync(string userId, CancellationToken ct = default);

    Task DeleteBySubjectAsync(YearReviewSubject subject, string subjectId, CancellationToken ct = default);
}
