using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface IMovieReactionRepository
{
    Task<MovieReaction> AddAsync(MovieReaction reaction, CancellationToken ct = default);

    Task<bool> DeleteAsync(
        string eventId,
        string movieId,
        string participantId,
        MovieReactionKind reaction,
        CancellationToken ct = default);

    Task<long> DeleteByMovieIdsAsync(string eventId, IReadOnlyCollection<string> movieIds, CancellationToken ct = default);

    Task DeleteByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default);

    Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyList<MovieReaction>> ListByEventAndMovieIdsAsync(
        string eventId,
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default);

    Task<IReadOnlyList<MovieReaction>> ListByParticipantIdsAsync(
        IReadOnlyCollection<string> participantIds,
        CancellationToken ct = default);
}
