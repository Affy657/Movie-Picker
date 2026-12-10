using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class GetFriendGroupRankingHandler : IGetFriendGroupRankingHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IMovieRepository _movies;
    private readonly IVoteRepository _votes;
    private readonly ISeenMarkRepository _seenMarks;
    private readonly IMovieRatingRepository _ratings;
    private readonly TimeProvider _clock;

    public GetFriendGroupRankingHandler(
        IFriendGroupRepository groups,
        IEventRepository events,
        IParticipantRepository participants,
        IMovieRepository movies,
        IVoteRepository votes,
        ISeenMarkRepository seenMarks,
        IMovieRatingRepository ratings,
        TimeProvider clock)
    {
        _groups = groups;
        _events = events;
        _participants = participants;
        _movies = movies;
        _votes = votes;
        _seenMarks = seenMarks;
        _ratings = ratings;
        _clock = clock;
    }

    public async Task<FriendGroupRankingResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var members = new[] { new FriendGroupMember(group.OwnerId, group.CreatedAt) }.Concat(group.Members).ToList();
        var nights = await FinishedNightsOfAsync(members, ct);

        var history = nights.Count == 0 ? FriendGroupHistory.Empty : await LoadHistoryAsync(nights, ct);
        return new FriendGroupRankingResponse
        {
            NightCount = nights.Count,
            Members = members.Select(history.StatsOf).ToList()
        };
    }

    private Task<List<Event>> FinishedNightsOfAsync(List<FriendGroupMember> members, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        return AccountNights.JoinedByAsync(
            _participants,
            _events,
            members.Select(member => member.UserId),
            night => night.HasWinner && night.IsOver(now),
            ct);
    }

    private async Task<FriendGroupHistory> LoadHistoryAsync(List<Event> nights, CancellationToken ct)
    {
        var nightIds = nights.Select(night => night.Id).ToList();
        var records = await AccountNights.RecordsOfAsync(_participants, _movies, _ratings, nightIds, ct);

        var participantIds = records.Participants.Select(participant => participant.Id).ToList();
        var votesTask = _votes.ListByParticipantIdsAsync(participantIds, ct);
        var seenTask = _seenMarks.ListByParticipantIdsAsync(participantIds, ct);
        await Task.WhenAll(votesTask, seenTask);

        return new FriendGroupHistory(
            nights,
            records.Participants,
            records.Movies,
            votesTask.Result,
            seenTask.Result,
            records.Ratings);
    }
}
