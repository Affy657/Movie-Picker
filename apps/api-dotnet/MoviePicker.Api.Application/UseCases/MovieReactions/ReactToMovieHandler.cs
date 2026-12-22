using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.MovieReactions;

public sealed class ReactToMovieHandler : IReactToMovieHandler
{
    private readonly IEventRepository _eventRepository;
    private readonly IMovieRepository _movieRepository;
    private readonly IParticipantRepository _participantRepository;
    private readonly IMovieReactionRepository _reactionRepository;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;

    public ReactToMovieHandler(
        IEventRepository eventRepository,
        IMovieRepository movieRepository,
        IParticipantRepository participantRepository,
        IMovieReactionRepository reactionRepository,
        IUnitOfWork unitOfWork,
        TimeProvider clock)
    {
        _eventRepository = eventRepository;
        _movieRepository = movieRepository;
        _participantRepository = participantRepository;
        _reactionRepository = reactionRepository;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task HandleAsync(
        string userId,
        string slug,
        string movieId,
        MovieReactionRequest request,
        CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        var (evt, movie, participant) = await MovieActionContext.ResolveOwnedMovieAsync(
            _eventRepository,
            _movieRepository,
            _participantRepository,
            userId,
            now,
            slug,
            movieId,
            request.ParticipantId,
            Errors.ReactionOwnParticipationOnly,
            ct);

        var reaction = new MovieReaction
        {
            EventId = evt.Id,
            MovieId = movie.Id,
            ParticipantId = participant.Id,
            Reaction = request.Reaction.GetValueOrDefault(),
            CreatedAt = now
        };

        await _unitOfWork.ExecuteAsync(
            async token =>
            {
                await _eventRepository.LockForWriteAsync(evt.Id, token);
                await MovieActionContext.EnsureMovieAndParticipantRemainAsync(
                    _movieRepository, _participantRepository, evt.Id, movie.Id, participant.Id, token);
                await _reactionRepository.AddAsync(reaction, token);
            },
            ct);
    }
}
