using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public sealed record ProposedMovieRanking(
    int TmdbId,
    MovieMediaType MediaType,
    string Title,
    string Year,
    string? PosterPath,
    IReadOnlyList<int> GenreIds,
    int EventCount);

public sealed record EventMoviePreview(string EventId, string Title, string? PosterPath);

public interface IMovieRepository
{
    Task<Movie?> GetByIdAsync(string movieId, CancellationToken ct = default);
    Task<IReadOnlyList<Movie>> ListByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default);
    Task<IReadOnlyList<MovieListTitle>> ListTitlesByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default);
    Task<Movie?> GetByIdAndEventIdAsync(string movieId, string eventId, CancellationToken ct = default);
    Task<IReadOnlyList<Movie>> ListByEventIdAsync(string eventId, CancellationToken ct = default);
    Task<IReadOnlyList<Movie>> ListByEventIdsAsync(IReadOnlyCollection<string> eventIds, CancellationToken ct = default);

    Task<IReadOnlyList<EventMoviePreview>> ListTopVotedByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        int perEvent,
        CancellationToken ct = default);

    Task<IReadOnlyList<Movie>> ListByEventIdsAndTmdbIdAsync(
        IReadOnlyCollection<string> eventIds,
        int tmdbId,
        MovieMediaType mediaType,
        CancellationToken ct = default);
    Task<bool> ExistsByEventAndTmdbIdAsync(string eventId, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);
    Task<bool> ExistsByEventAndTitleCaseInsensitiveAsync(string eventId, string title, string? year, CancellationToken ct = default);
    Task<int> CountByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default);
    Task<Movie> InsertAsync(Movie movie, CancellationToken ct = default);

    Task<Movie> InsertWithUntimedIdAsync(Movie movie, CancellationToken ct = default);

    Task<long> DeleteByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default);
    Task UpdatePitchNoteAsync(string movieId, string? pitchNote, CancellationToken ct = default);

    Task UpdateWheelExclusionAsync(string movieId, bool excluded, CancellationToken ct = default);

    Task UpdateGenresAsync(string movieId, IReadOnlyList<int> genreIds, CancellationToken ct = default);

    Task<IReadOnlyList<Movie>> ListByParticipantIdsAsync(IReadOnlyCollection<string> participantIds, CancellationToken ct = default);

    Task<IReadOnlyList<Movie>> ListMissingGenresAsync(int limit, CancellationToken ct = default);

    Task<IReadOnlyList<Movie>> ListWithLegacyPosterPathAsync(int limit, CancellationToken ct = default);

    Task UpdatePosterPathAsync(string movieId, string? posterPath, CancellationToken ct = default);

    Task<IReadOnlyList<string>> ListIdsByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default);

    Task<int> CountByEventIdAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyDictionary<string, int>> CountByEventIdsAsync(IReadOnlyCollection<string> eventIds, CancellationToken ct = default);

    Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default);

    Task<IReadOnlyList<ProposedMovieRanking>> ListMostProposedAsync(
        int minEventCount,
        DateTimeOffset proposedSince,
        int limit,
        CancellationToken ct = default);
}
