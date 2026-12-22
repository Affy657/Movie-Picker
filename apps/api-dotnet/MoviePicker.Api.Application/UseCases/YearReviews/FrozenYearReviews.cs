using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public sealed record ComputedYearReview<TReview>(TReview Review, int FilmCount, IReadOnlyCollection<string> PersonUserIds)
    where TReview : class;

public sealed class FrozenYearReviews
{
    private readonly IYearReviewSnapshotRepository _snapshots;
    private readonly IUserRepository _users;

    public FrozenYearReviews(IYearReviewSnapshotRepository snapshots, IUserRepository users)
    {
        _snapshots = snapshots;
        _users = users;
    }

    public async Task<TReview> ReadAsync<TReview>(
        YearReviewSnapshotKey key,
        DateTimeOffset now,
        Func<Task<ComputedYearReview<TReview>>> compute,
        CancellationToken ct)
        where TReview : class, IYearReviewWithPeople
    {
        if (!YearReviewCalendar.IsSettled(key.Year, now))
            return (await compute()).Review;

        var frozen = await _snapshots.FindAsync<TReview>(key, ct) ?? await FreezeAsync(key, now, compute, ct);
        return await WithPeopleAsTheyAreNowAsync(frozen, ct);
    }

    public async Task<IReadOnlyList<int>> YearsAsync(
        YearReviewSubject subject,
        string subjectId,
        IEnumerable<int> liveYears,
        CancellationToken ct)
    {
        var frozen = await _snapshots.FilmCountsByYearAsync(subject, subjectId, ct);
        return liveYears
            .Where(year => !frozen.ContainsKey(year))
            .Concat(frozen.Where(entry => entry.Value > 0).Select(entry => entry.Key))
            .Distinct()
            .OrderByDescending(year => year)
            .ToList();
    }

    private async Task<TReview> FreezeAsync<TReview>(
        YearReviewSnapshotKey key,
        DateTimeOffset now,
        Func<Task<ComputedYearReview<TReview>>> compute,
        CancellationToken ct)
        where TReview : class
    {
        var computed = await compute();
        return await _snapshots.KeepFirstAsync(
            new YearReviewSnapshot<TReview>(key, computed.Review, computed.FilmCount, computed.PersonUserIds, now),
            ct);
    }

    private async Task<TReview> WithPeopleAsTheyAreNowAsync<TReview>(TReview review, CancellationToken ct)
        where TReview : IYearReviewWithPeople
    {
        var people = review.PeopleShown().Where(person => person.UserId is not null).ToList();
        if (people.Count == 0)
            return review;

        var accountIds = people.Select(person => person.UserId!).Distinct(StringComparer.Ordinal).ToList();
        var accounts = (await _users.ListByIdsAsync(accountIds, ct)).ToDictionary(user => user.Id, StringComparer.Ordinal);
        foreach (var person in people)
        {
            if (!accounts.TryGetValue(person.UserId!, out var account))
                continue;
            person.DisplayName = account.DisplayName;
            person.AvatarId = account.DisplayedAvatarId;
        }
        return review;
    }
}
