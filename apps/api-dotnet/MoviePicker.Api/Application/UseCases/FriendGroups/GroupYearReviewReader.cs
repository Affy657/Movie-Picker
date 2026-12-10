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
    private readonly TimeProvider _clock;

    public GroupYearReviewReader(
        IEventRepository events,
        IParticipantRepository participants,
        IMovieRepository movies,
        IMovieRatingRepository ratings,
        IUserRepository users,
        TimeProvider clock)
    {
        _nights = new YearReviewNightsReader(events, participants, movies, ratings);
        _users = users;
        _clock = clock;
    }

    public async Task<GroupYearReviewResponse> ReadAsync(FriendGroup group, int year, CancellationToken ct, YearReviewAudience audience = YearReviewAudience.Members)
    {
        var now = _clock.GetUtcNow();
        if (!GroupYearReview.IsOpen(year, now))
            throw Errors.YearReviewNotFound();

        var memberIds = GroupYearReview.MemberIdsOf(group);
        var peopleTask = _users.ListByIdsAsync(memberIds.ToList(), ct);
        var nights = await _nights.ReadAsync(memberIds, year, now, ct);
        var people = await peopleTask;

        return GroupYearReview.Build(new GroupYearReviewData(
            group,
            year,
            now,
            nights.Nights,
            nights.Participants,
            nights.Movies,
            nights.Ratings,
            people.ToDictionary(user => user.Id, StringComparer.Ordinal),
            audience));
    }
}
