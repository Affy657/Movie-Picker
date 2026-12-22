using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface IParticipantRepository
{
    Task<Participant?> FindByEventAndUserIdAsync(string eventId, string userId, CancellationToken ct = default);
    Task<Participant?> FindByIdAndEventIdAsync(string participantId, string eventId, CancellationToken ct = default);
    Task<Participant> AddAsync(Participant participant, CancellationToken ct = default);

    Task<IReadOnlyList<string>> ListDistinctEventIdsByUserIdAsync(string userId, CancellationToken ct = default);

    Task<IReadOnlyList<Participant>> ListByUserIdAsync(string userId, int limit = 0, CancellationToken ct = default);

    Task<IReadOnlyList<Participant>> ListByUserIdsAsync(
        IReadOnlyCollection<string> userIds,
        int limit = 0,
        CancellationToken ct = default);

    Task<int> CountByEventIdAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyDictionary<string, int>> CountByEventIdsAsync(IReadOnlyCollection<string> eventIds, CancellationToken ct = default);

    Task<IReadOnlyList<Participant>> ListByEventIdAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyList<Participant>> ListByEventIdsAsync(IReadOnlyCollection<string> eventIds, CancellationToken ct = default);

    Task<IReadOnlyList<Participant>> ListFirstByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        int perEvent,
        CancellationToken ct = default);

    Task<bool> MarkRatingPromptedAsync(
        string participantId,
        string eventId,
        DateTimeOffset promptedAt,
        CancellationToken ct = default);

    Task<bool> DeleteAsync(string participantId, string eventId, CancellationToken ct = default);

    Task<bool> HandOverToAccountAsync(string participantId, string eventId, string userId, CancellationToken ct = default);

    Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default);

    Task<long> AnonymizeByUserIdAsync(string userId, string anonymizedPseudo, CancellationToken ct = default);
}
