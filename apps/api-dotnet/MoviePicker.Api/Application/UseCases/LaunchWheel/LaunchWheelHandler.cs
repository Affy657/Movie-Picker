using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Observability;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LaunchWheel;

public sealed class LaunchWheelHandler : ILaunchWheelHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IMovieRepository _movieRepository;
    private readonly IVoteRepository _voteRepository;
    private readonly ICurrentUserAccessor _currentUserAccessor;
    private readonly IPosterImageStore _posterImageStore;
    private readonly IWinnerRuntimes _winnerRuntimes;
    private readonly IAgeLimitedTitles _ageLimitedTitles;
    private readonly ILogger<LaunchWheelHandler> _logger;
    private readonly TimeProvider _clock;

    public LaunchWheelHandler(
        IEventRepository eventRepository,
        IMovieRepository movieRepository,
        IVoteRepository voteRepository,
        ICurrentUserAccessor currentUserAccessor,
        IPosterImageStore posterImageStore,
        IWinnerRuntimes winnerRuntimes,
        IAgeLimitedTitles ageLimitedTitles,
        ILogger<LaunchWheelHandler> logger,
        TimeProvider clock)
    {
        _eventRepository = eventRepository;
        _movieRepository = movieRepository;
        _voteRepository = voteRepository;
        _currentUserAccessor = currentUserAccessor;
        _posterImageStore = posterImageStore;
        _winnerRuntimes = winnerRuntimes;
        _ageLimitedTitles = ageLimitedTitles;
        _logger = logger;
        _clock = clock;
    }

    public async Task<WheelResponse> HandleAsync(string slug, int? expectedWinnerCount = null, CancellationToken ct = default)
    {
        var evt = await HostedEvent.LoadForHostEvenFinishedAsync(
            _eventRepository,
            _currentUserAccessor.GetUserId(),
            slug,
            ct);

        if (expectedWinnerCount is { } expected && evt.Winners.Count > expected
            && await ReplayLatestDrawAsync(evt, ct) is { } replayed)
            return replayed;

        if (evt.IsFinished(_clock.GetUtcNow()))
            throw Errors.EventFinished();

        if (evt.RemainingWinnerSlots == 0)
            throw Errors.WinnersAllDrawn(evt.TargetWinnerCount);

        var proposed = await _movieRepository.ListByEventIdAsync(evt.Id, ct);
        if (proposed.Count == 0)
            throw Errors.NoMovieProposed();

        var movies = evt.LeavingOffThemeTitlesOutOfTheDraw(await _ageLimitedTitles.LeaveOutOfTheDrawAsync(evt, proposed, ct));

        var eligibleCount = movies.Count(m => !m.ExcludedFromWheel);
        if (eligibleCount == 0)
            throw Errors.AllMoviesExcluded();

        var alreadyPicked = evt.GetWinnerMovieIds();
        var drawableCount = movies.Count(m => !m.ExcludedFromWheel && !alreadyPicked.Contains(m.Id));
        if (drawableCount == 0)
            throw Errors.NothingLeftToDraw();

        var mode = (evt.Config ?? EventConfig.SavedWithoutSettings).WheelMode;
        var scores = await _voteRepository.AggregateScoresByMovieIdsAsync(
            movies.Select(m => m.Id).ToList(),
            ct);

        var winner = WheelWinnerPicker.Pick(
            movies,
            id => scores.TryGetValue(id, out var a) ? a.Score : 0,
            mode,
            Random.Shared,
            excludedMovieIds: alreadyPicked);

        var runtimeMinutes = await _winnerRuntimes.LookUpAsync(winner, ct);
        var now = _clock.GetUtcNow();
        var updated = evt with
        {
            Winners = [.. evt.Winners, new EventWinner
            {
                MovieId = winner.Id,
                Method = WinnerPickMethod.Wheel,
                PickedAt = now,
                RuntimeMinutes = runtimeMinutes
            }],
            UpdatedAt = now
        };

        await _eventRepository.UpdateAsync(updated, ct);
        ApiMetrics.RecordDraw(mode);
        _logger.LogInformation("Wheel launched for event {EventId}, winner: {MovieId} (mode: {WheelMode})", evt.Id, winner.Id, mode);


        var message = drawableCount == 1
            ? "Only one movie in the draw: direct winner"
            : "Wheel spun";

        var winnerPoster = _posterImageStore.ToPublicPosterPath(winner.PosterPath);
        return new WheelResponse
        {
            Winner = WinnerMovieResponse.Of(evt, winner, winnerPoster),
            Message = message
        };
    }

    private async Task<WheelResponse?> ReplayLatestDrawAsync(Event evt, CancellationToken ct)
    {
        var latest = await _movieRepository.GetByIdAsync(evt.Winners[^1].MovieId, ct);
        if (latest is null)
            return null;

        return new WheelResponse
        {
            Winner = WinnerMovieResponse.Of(evt, latest, _posterImageStore.ToPublicPosterPath(latest.PosterPath)),
            Message = "Wheel already spun"
        };
    }
}
