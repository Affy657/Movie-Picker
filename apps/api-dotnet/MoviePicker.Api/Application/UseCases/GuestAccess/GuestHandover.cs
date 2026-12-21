using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.GuestAccess;

public interface IGuestHandover
{
    Task HandOverAsync(string guestUserId, string accountUserId, string? keptSessionKey, CancellationToken ct = default);
}

public sealed class GuestHandover : IGuestHandover
{
    private readonly IUserRepository _users;
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IVoteRepository _votes;
    private readonly ISeenMarkRepository _seenMarks;
    private readonly IMovieRatingRepository _ratings;
    private readonly IMovieReactionRepository _reactions;
    private readonly IMovieRepository _movies;
    private readonly IAuthSessionInvalidator _sessions;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ILogger<GuestHandover> _logger;

    public GuestHandover(
        IUserRepository users,
        IEventRepository events,
        IParticipantRepository participants,
        IVoteRepository votes,
        ISeenMarkRepository seenMarks,
        IMovieRatingRepository ratings,
        IMovieReactionRepository reactions,
        IMovieRepository movies,
        IAuthSessionInvalidator sessions,
        IUnitOfWork unitOfWork,
        ILogger<GuestHandover> logger)
    {
        _users = users;
        _events = events;
        _participants = participants;
        _votes = votes;
        _seenMarks = seenMarks;
        _ratings = ratings;
        _reactions = reactions;
        _movies = movies;
        _sessions = sessions;
        _unitOfWork = unitOfWork;
        _logger = logger;
    }

    public async Task HandOverAsync(string guestUserId, string accountUserId, string? keptSessionKey, CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(guestUserId) || guestUserId == accountUserId)
            return;
        var guest = await _users.GetByIdAsync(guestUserId, ct);
        if (guest is not { IsGuest: true })
            return;
        var account = await _users.GetByIdAsync(accountUserId, ct);
        if (account is null || account.IsGuest)
            return;

        foreach (var place in await _participants.ListByUserIdAsync(guestUserId, 0, ct))
            await HandOverPlaceAsync(place, accountUserId, ct);

        await _users.DeleteAsync(guestUserId, ct);
        await _sessions.InvalidateOthersForUserAsync(guestUserId, keptSessionKey, ct);
        _logger.LogInformation("Guest {GuestUserId} handed over to account {UserId}", guestUserId, accountUserId);
    }

    private Task HandOverPlaceAsync(Participant place, string accountUserId, CancellationToken ct) =>
        _unitOfWork.ExecuteAsync(
            async token =>
            {
                await _events.LockForWriteAsync(place.EventId, token);
                if (await _participants.FindByEventAndUserIdAsync(place.EventId, accountUserId, token) is null)
                {
                    await _participants.HandOverToAccountAsync(place.Id, place.EventId, accountUserId, token);
                    return;
                }

                await EventChildData.PurgeParticipantTracesAsync(
                    _votes, _seenMarks, _ratings, _reactions, _movies, place.EventId, place.Id, token);
                await _participants.DeleteAsync(place.Id, place.EventId, token);
            },
            ct);
}
