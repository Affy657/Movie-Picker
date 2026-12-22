using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.SeenMarks;

public sealed class WatchedSeenMarks : IWatchedSeenMarks
{
    private readonly IParticipantRepository _participants;
    private readonly IMovieRepository _movies;
    private readonly IUserRepository _users;
    private readonly ISeenMarkRepository _seenMarks;
    private readonly IEventRepository _events;
    private readonly WatchedHistoryReader _history;
    private readonly ILogger<WatchedSeenMarks> _logger;

    public WatchedSeenMarks(
        IParticipantRepository participants,
        IMovieRepository movies,
        IUserRepository users,
        ISeenMarkRepository seenMarks,
        IEventRepository events,
        WatchedHistoryReader history,
        ILogger<WatchedSeenMarks> logger)
    {
        _participants = participants;
        _movies = movies;
        _users = users;
        _seenMarks = seenMarks;
        _events = events;
        _history = history;
        _logger = logger;
    }

    public async Task MarkProposalAsync(Event night, Movie movie, CancellationToken ct = default)
    {
        if (night.HasWinner)
            return;

        try
        {
            var participants = await _participants.ListByEventIdAsync(night.Id, ct);
            var sharing = await SharingWatchedFilmsAsync(participants, ct);
            var histories = await Task.WhenAll(sharing.Select(participant => _history.ReadKeysAsync(participant.UserId!, ct)));
            var watchers = sharing
                .Where((_, index) => histories[index].Contains(movie.TmdbId, movie.MediaType))
                .ToList();
            foreach (var participant in watchers)
                await MarkAsync(night, movie, participant, ct);

            await SignalAsync(night, watchers.Count, ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Automatic seen marks failed for movie {MovieId} in movie night {EventId}", movie.Id, night.Id);
        }
    }

    public async Task MarkNewcomerAsync(Event night, Participant newcomer, CancellationToken ct = default)
    {
        if (night.HasWinner || string.IsNullOrEmpty(newcomer.UserId))
            return;

        try
        {
            var user = await _users.GetByIdAsync(newcomer.UserId, ct);
            if (user is null || !SharesWatchedFilms(user))
                return;

            var movies = await _movies.ListByEventIdAsync(night.Id, ct);
            if (movies.Count == 0)
                return;

            var watched = await _history.ReadKeysAsync(user.Id, ct);
            var marked = 0;
            foreach (var movie in movies.Where(m => watched.Contains(m.TmdbId, m.MediaType)))
            {
                await MarkAsync(night, movie, newcomer, ct);
                marked++;
            }

            await SignalAsync(night, marked, ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Automatic seen marks failed for participant {ParticipantId} in movie night {EventId}", newcomer.Id, night.Id);
        }
    }

    private static bool SharesWatchedFilms(User user) => user.IsProfilePublic && user.IsWatchedPublic;

    private async Task<List<Participant>> SharingWatchedFilmsAsync(
        IReadOnlyList<Participant> participants,
        CancellationToken ct)
    {
        var withAccount = participants.Where(p => !string.IsNullOrEmpty(p.UserId)).ToList();
        if (withAccount.Count == 0)
            return [];

        var users = await _users.ListByIdsAsync(withAccount.Select(p => p.UserId!).Distinct().ToList(), ct);
        var sharingIds = users.Where(SharesWatchedFilms).Select(u => u.Id).ToHashSet(StringComparer.Ordinal);
        return withAccount.Where(p => sharingIds.Contains(p.UserId!)).ToList();
    }

    private Task<SeenMark> MarkAsync(Event night, Movie movie, Participant participant, CancellationToken ct) =>
        _seenMarks.AddAsync(
            new SeenMark
            {
                EventId = night.Id,
                MovieId = movie.Id,
                ParticipantId = participant.Id,
                Automatic = true
            },
            ct);

    private async Task SignalAsync(Event night, int marked, CancellationToken ct)
    {
        if (marked > 0)
            await _events.MarkChangedAsync(night.Id, ct);
    }
}
