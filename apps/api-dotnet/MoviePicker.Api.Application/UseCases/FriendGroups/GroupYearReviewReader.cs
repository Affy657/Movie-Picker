using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class GroupYearReviewReader
{
    private readonly YearReviewNightsReader _nights;
    private readonly IUserRepository _users;
    private readonly FrozenYearReviews _frozen;
    private readonly TimeProvider _clock;

    public GroupYearReviewReader(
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

    public async Task<GroupYearReviewResponse> ReadAsync(FriendGroup group, int year, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        if (!GroupYearReview.IsOpen(year, now))
            throw Errors.YearReviewNotFound();

        return await _frozen.ReadAsync(
            new YearReviewSnapshotKey(YearReviewSubject.Group, group.Id, year),
            now,
            () => ComputeAsync(group, year, now, ct),
            ct);
    }

    public async Task<YearReviewYearsResponse> ListYearsAsync(FriendGroup group, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        var nights = await _nights.HeldByGroupAsync(group.Id, now, ct);
        var years = await _frozen.YearsAsync(
            YearReviewSubject.Group,
            group.Id,
            YearReviewCalendar.YearsOf(nights.Where(group.KeepsNight), now),
            ct);
        return new YearReviewYearsResponse { Years = years };
    }

    private async Task<ComputedYearReview<GroupYearReviewResponse>> ComputeAsync(
        FriendGroup group,
        int year,
        DateTimeOffset now,
        CancellationToken ct)
    {
        var memberIds = GroupYearReview.MemberIdsOf(group);
        var peopleTask = _users.ListByIdsAsync(memberIds.ToList(), ct);
        var nights = await _nights.ReadGroupAsync(group.Id, year, now, ct);
        var people = await peopleTask;

        var review = GroupYearReview.Build(new GroupYearReviewData(
            group,
            year,
            now,
            nights.Nights,
            nights.Participants,
            nights.Movies,
            nights.Ratings,
            people.ToDictionary(user => user.Id, StringComparer.Ordinal)));
        var personUserIds = nights.Participants
            .Select(participant => participant.UserId)
            .OfType<string>()
            .Concat(memberIds)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        return new ComputedYearReview<GroupYearReviewResponse>(review, review.FilmCount, personUserIds);
    }
}
