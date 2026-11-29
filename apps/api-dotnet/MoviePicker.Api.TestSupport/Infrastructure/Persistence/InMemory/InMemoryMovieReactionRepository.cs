using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryMovieReactionRepository : IMovieReactionRepository
{
    private readonly ConcurrentDictionary<(string EventId, string MovieId, string ParticipantId, MovieReactionKind Reaction), MovieReaction> _byKey = new();

    public Task<MovieReaction> AddAsync(MovieReaction reaction, CancellationToken ct = default)
    {
        var key = (reaction.EventId, reaction.MovieId, reaction.ParticipantId, reaction.Reaction);
        var stored = _byKey.GetOrAdd(key, _ => reaction with
        {
            Id = string.IsNullOrEmpty(reaction.Id) ? Guid.NewGuid().ToString("N")[..24] : reaction.Id,
            CreatedAt = reaction.CreatedAt == default ? DateTimeOffset.UtcNow : reaction.CreatedAt
        });
        return Task.FromResult(stored);
    }

    public Task<bool> DeleteAsync(
        string eventId,
        string movieId,
        string participantId,
        MovieReactionKind reaction,
        CancellationToken ct = default) =>
        Task.FromResult(_byKey.TryRemove((eventId, movieId, participantId, reaction), out _));

    public Task<long> DeleteByMovieIdsAsync(string eventId, IReadOnlyCollection<string> movieIds, CancellationToken ct = default) =>
        Task.FromResult(RemoveWhere(r => r.EventId == eventId && movieIds.Contains(r.MovieId)));

    public Task DeleteByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default)
    {
        RemoveWhere(r => r.EventId == eventId && r.ParticipantId == participantId);
        return Task.CompletedTask;
    }

    public Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default) =>
        Task.FromResult(RemoveWhere(r => r.EventId == eventId));

    public Task<IReadOnlyList<MovieReaction>> ListByEventAndMovieIdsAsync(
        string eventId,
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<MovieReaction>>(
            _byKey.Values.Where(r => r.EventId == eventId && movieIds.Contains(r.MovieId)).OrderBy(r => r.CreatedAt).ToList());

    public Task<IReadOnlyList<MovieReaction>> ListByParticipantIdsAsync(
        IReadOnlyCollection<string> participantIds,
        CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<MovieReaction>>(
            _byKey.Values.Where(r => participantIds.Contains(r.ParticipantId)).OrderBy(r => r.CreatedAt).ToList());

    private long RemoveWhere(Func<MovieReaction, bool> predicate)
    {
        long removed = 0;
        foreach (var (key, value) in _byKey.ToArray())
        {
            if (predicate(value) && _byKey.TryRemove(key, out _))
                removed++;
        }

        return removed;
    }
}
