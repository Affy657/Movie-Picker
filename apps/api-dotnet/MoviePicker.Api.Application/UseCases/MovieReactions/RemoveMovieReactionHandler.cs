using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.MovieReactions;

public sealed class RemoveMovieReactionHandler : IRemoveMovieReactionHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IMovieRepository _movieRepository;
    private readonly IParticipantRepository _participantRepository;
    private readonly IMovieReactionRepository _reactionRepository;
    private readonly TimeProvider _clock;

    public RemoveMovieReactionHandler(
        IEventRepository eventRepository,
        IMovieRepository movieRepository,
        IParticipantRepository participantRepository,
        IMovieReactionRepository reactionRepository,
        TimeProvider clock)
    {
        _eventRepository = eventRepository;
        _movieRepository = movieRepository;
        _participantRepository = participantRepository;
        _reactionRepository = reactionRepository;
        _clock = clock;
    }

    public async Task HandleAsync(
        string userId,
        string slug,
        string movieId,
        MovieReactionRequest request,
        CancellationToken ct = default)
    {
        var (evt, movie, participant) = await MovieActionContext.ResolveOwnedMovieAsync(
            _eventRepository,
            _movieRepository,
            _participantRepository,
            userId,
            _clock.GetUtcNow(),
            slug,
            movieId,
            request.ParticipantId,
            Errors.ReactionOwnParticipationOnly,
            ct);

        var removed = await _reactionRepository.DeleteAsync(
            evt.Id, movie.Id, participant.Id, request.Reaction.GetValueOrDefault(), ct);
        if (removed)
            await _eventRepository.MarkChangedAsync(evt.Id, ct);
    }
}
