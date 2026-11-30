using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class GroupYearReviewReader
{
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IMovieRepository _movies;
    private readonly IMovieRatingRepository _ratings;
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
        _events = events;
        _participants = participants;
        _movies = movies;
        _ratings = ratings;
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
        var nights = await HeldNightsOfAsync(memberIds, year, now, ct);
        var nightIds = nights.Select(night => night.Id).ToList();
        var participantsTask = nightIds.Count == 0 ? Task.FromResult<IReadOnlyList<Participant>>([]) : _participants.ListByEventIdsAsync(nightIds, ct);
        var moviesTask = nightIds.Count == 0 ? Task.FromResult<IReadOnlyList<Movie>>([]) : _movies.ListByEventIdsAsync(nightIds, ct);
        var ratingsTask = nightIds.Count == 0 ? Task.FromResult<IReadOnlyList<MovieRating>>([]) : _ratings.ListByEventIdsAsync(nightIds, ct);
        await Task.WhenAll(peopleTask, participantsTask, moviesTask, ratingsTask);

        return GroupYearReview.Build(new GroupYearReviewData(
            group,
            year,
            now,
            nights,
            participantsTask.Result,
            moviesTask.Result,
            ratingsTask.Result,
            peopleTask.Result.ToDictionary(user => user.Id, StringComparer.Ordinal),
            audience));
    }

    private async Task<List<Event>> HeldNightsOfAsync(IReadOnlyList<string> memberIds, int year, DateTimeOffset now, CancellationToken ct)
    {
        var joined = await Task.WhenAll(memberIds.Select(memberId =>
            _participants.ListByUserIdAsync(memberId, GetFriendGroupRankingHandler.NightsPerMemberCap, ct)));
        var nightIds = joined.SelectMany(participants => participants)
            .Select(participant => participant.EventId)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        if (nightIds.Count == 0)
            return [];

        var yearPrefix = $"{year:D4}-";
        return (await _events.ListByIdsAsync(nightIds, ct))
            .Where(night => night.HasWinner && night.IsOver(now) && night.Date.StartsWith(yearPrefix, StringComparison.Ordinal))
            .ToList();
    }
}
