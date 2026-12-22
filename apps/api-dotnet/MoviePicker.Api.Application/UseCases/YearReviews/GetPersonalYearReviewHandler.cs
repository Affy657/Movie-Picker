using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public sealed class GetPersonalYearReviewHandler : IGetPersonalYearReviewHandler
{
    private readonly YearReviewNightsReader _nights;
    private readonly IUserRepository _users;
    private readonly FrozenYearReviews _frozen;
    private readonly TimeProvider _clock;

    public GetPersonalYearReviewHandler(
        YearReviewNightsReader nights,
        IUserRepository users,
        FrozenYearReviews frozen,
        TimeProvider clock)
    {
        _nights = nights;
        _users = users;
        _frozen = frozen;
        _clock = clock;
    }

    public async Task<PersonalYearReviewResponse> HandleAsync(string userId, int year, CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        if (!YearReviewCalendar.IsOpen(year, now))
            throw Errors.YearReviewNotFound();

        return await _frozen.ReadAsync(
            new YearReviewSnapshotKey(YearReviewSubject.Personal, userId, year),
            now,
            () => ComputeAsync(userId, year, now, ct),
            ct);
    }

    public async Task<YearReviewYearsResponse> ListYearsAsync(string userId, CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        var nights = await _nights.JoinedByAsync(userId, ct);
        var years = await _frozen.YearsAsync(
            YearReviewSubject.Personal,
            userId,
            YearReviewCalendar.YearsOf(nights, now),
            ct);
        return new YearReviewYearsResponse { Years = years };
    }

    private async Task<ComputedYearReview<PersonalYearReviewResponse>> ComputeAsync(
        string userId,
        int year,
        DateTimeOffset now,
        CancellationToken ct)
    {
        var nights = await _nights.ReadAsync([userId], year, now, ct);
        var accountIds = nights.Participants
            .Select(participant => participant.UserId)
            .OfType<string>()
            .Append(userId)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        var people = await _users.ListByIdsAsync(accountIds, ct);

        var review = PersonalYearReview.Build(new PersonalYearReviewData(
            userId,
            year,
            now,
            nights,
            people.ToDictionary(user => user.Id, StringComparer.Ordinal)));
        return new ComputedYearReview<PersonalYearReviewResponse>(review, review.FilmCount, accountIds);
    }
}
