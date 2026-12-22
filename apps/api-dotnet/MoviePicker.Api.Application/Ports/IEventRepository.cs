using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface IEventRepository
{
    Task<Event?> GetBySlugAsync(string slug, CancellationToken ct = default);
    Task<Event?> GetByRecapSlugAsync(string recapSlug, CancellationToken ct = default);
    Task<Event> AddAsync(Event evt, CancellationToken ct = default);
    Task<Event> UpdateAsync(Event evt, CancellationToken ct = default);

    Task LockForWriteAsync(string eventId, CancellationToken ct = default);

    Task MarkChangedAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListByCreatorUserIdAsync(string creatorUserId, int limit, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListAllByCreatorUserIdAsync(string creatorUserId, CancellationToken ct = default);

    Task<IReadOnlyList<string>> ListIdsByCreatorUserIdAsync(string creatorUserId, CancellationToken ct = default);
    Task<Event?> FindByCreationRequestAsync(string creatorUserId, string creationRequestId, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListByIdsAsync(IReadOnlyCollection<string> eventIds, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListOpenByGroupIdsAsync(
        IReadOnlyCollection<string> groupIds,
        DateTimeOffset utcNow,
        CancellationToken ct = default);

    Task<IReadOnlyList<HeldGroupNightTally>> TallyHeldByGroupIdsAsync(
        IReadOnlyCollection<string> groupIds,
        DateTimeOffset utcNow,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListLatestHeldByGroupIdAsync(
        string groupId,
        DateTimeOffset utcNow,
        int limit,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListLatestFinishedByGroupIdAsync(
        string groupId,
        DateTimeOffset utcNow,
        int limit,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListTitleMatchesAsync(
        string creatorUserId,
        IReadOnlyCollection<string> eventIds,
        IReadOnlyCollection<string> groupIds,
        string query,
        CancellationToken ct = default);

    Task<Event?> FindByCreatorAndTitleAsync(string creatorUserId, string title, CancellationToken ct = default);

    Task<bool> DeleteAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListOpenEventsStartingBetweenAsync(
        DateTimeOffset fromInclusive,
        DateTimeOffset toInclusive,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListOpenWithUnannouncedWheelPickAsync(
        DateTimeOffset startingFrom,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListMissingStartAtAsync(int limit, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListMissingRecapSlugAsync(int limit, CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListWithWinnerEndingBetweenAsync(
        DateTimeOffset fromExclusive,
        DateTimeOffset toInclusive,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListRecurringAwaitingNextOccurrenceAsync(
        string? creatorUserId,
        CancellationToken ct = default);

    Task<IReadOnlyList<Event>> ListAwaitingWatchlistCleanupAsync(
        DateTimeOffset utcNow,
        int limit,
        CancellationToken ct = default);

    Task<long> AnonymizeCreatorAsync(string creatorUserId, CancellationToken ct = default);
    Task<long> ForgetUserAsync(string userId, CancellationToken ct = default);
    Task<long> DetachGroupsAsync(IReadOnlyCollection<string> groupIds, CancellationToken ct = default);

    Task<bool> MarkWatchlistCleanedAsync(string eventId, DateTimeOffset cleanedAt, CancellationToken ct = default);
}

public sealed record HeldGroupNight(string Id, string GroupId, string Date, string Time, IReadOnlyList<string> WinnerMovieIds);

public sealed record HeldGroupNightTally(
    string GroupId,
    int NightCount,
    int FilmCount,
    string FirstNightDate,
    double? AverageFilmRating,
    IReadOnlyDictionary<DayOfWeek, int> NightsByWeekday,
    HeldGroupNight LastNight);
