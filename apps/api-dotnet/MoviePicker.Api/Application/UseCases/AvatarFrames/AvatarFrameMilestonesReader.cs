using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Application.UseCases.UserStats;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.AvatarFrames;

public sealed class AvatarFrameMilestonesReader
{
    private const int ParticipantsCap = 500;
    private const int CreatedEventsCap = 1000;

    private readonly IUserRepository _users;
    private readonly IParticipantRepository _participants;
    private readonly IEventRepository _events;
    private readonly IMovieRepository _movies;
    private readonly IMovieRatingRepository _ratings;
    private readonly TimeProvider _clock;

    public AvatarFrameMilestonesReader(
        IUserRepository users,
        IParticipantRepository participants,
        IEventRepository events,
        IMovieRepository movies,
        IMovieRatingRepository ratings,
        TimeProvider clock)
    {
        _users = users;
        _participants = participants;
        _events = events;
        _movies = movies;
        _ratings = ratings;
        _clock = clock;
    }

    public async Task<AvatarFrameMilestones> ReadAsync(string userId, CancellationToken ct = default)
    {
        var user = await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
        return await ReadAsync(user, ct);
    }

    public async Task<AvatarFrameMilestones> ReadAsync(User user, CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        var participantsTask = _participants.ListByUserIdAsync(user.Id, ParticipantsCap, ct);
        var createdTask = _events.ListByCreatorUserIdAsync(user.Id, CreatedEventsCap, ct);
        await Task.WhenAll(participantsTask, createdTask);
        var participants = await participantsTask;
        var nightsHosted = (await createdTask).Count(e => IsFinishedNight(e, now));

        var participantIds = participants.Select(p => p.Id).ToList();
        var nights = participants.Count == 0
            ? []
            : await _events.ListByIdsAsync(participants.Select(p => p.EventId).Distinct().ToList(), ct);
        var finishedNights = nights.Where(e => IsFinishedNight(e, now)).ToList();
        var (_, bestStreakWeeks) = GetUserStatsHandler.ComputeStreaks(finishedNights, now);

        var winningProposals = 0;
        var moviesRated = 0;
        if (participantIds.Count > 0)
        {
            var proposalsTask = _movies.ListByParticipantIdsAsync(participantIds, ct);
            var ratingsTask = _ratings.ListByParticipantIdsAsync(participantIds, ct);
            await Task.WhenAll(proposalsTask, ratingsTask);
            winningProposals = WinnerMovies.AmongProposals(AttributedProposals.Among(await proposalsTask, nights), nights).Count;
            moviesRated = (await ratingsTask).Count;
        }

        return new AvatarFrameMilestones(
            BestStreakWeeks: bestStreakWeeks,
            NightsAttended: finishedNights.Count,
            NightsHosted: nightsHosted,
            WinningProposals: winningProposals,
            MoviesRated: moviesRated,
            PopcornBest: user.PopcornBest,
            IsSupporter: user.SupporterSince is not null);
    }

    private static bool IsFinishedNight(Event night, DateTimeOffset now) => night.HasWinner && night.IsOver(now);
}
