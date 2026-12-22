using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface IWatchlistRepository
{
    Task<IReadOnlyList<WatchlistItem>> ListByUserIdAsync(string userId, int limit = 500, CancellationToken ct = default);

    Task<IReadOnlyList<WatchlistItem>> ListPageByUserIdAsync(
        string userId,
        int skip,
        int take,
        CancellationToken ct = default);

    Task<long> CountByUserIdAsync(string userId, CancellationToken ct = default);

    Task<long> CountLinkedToLetterboxdAsync(string userId, CancellationToken ct = default);

    Task<WatchlistItem?> GetOneAsync(string userId, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);

    Task<bool> AddAsync(WatchlistItem item, CancellationToken ct = default);

    Task<bool> RemoveAsync(string userId, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);

    Task<bool> SetLetterboxdSlugAsync(
        string userId,
        int tmdbId,
        MovieMediaType mediaType,
        string slug,
        CancellationToken ct = default);

    Task<long> RemoveForUsersAsync(IReadOnlyCollection<string> userIds, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);

    Task<long> DeleteAllForUserAsync(string userId, CancellationToken ct = default);

    Task UpdateGenresAsync(string itemId, IReadOnlyList<int> genreIds, CancellationToken ct = default);

    Task<IReadOnlyList<WatchlistItem>> ListMissingGenresAsync(int limit, CancellationToken ct = default);

    Task<IReadOnlyList<WatchlistItem>> ListWithLegacyPosterPathAsync(int limit, CancellationToken ct = default);

    Task UpdatePosterPathAsync(string itemId, string? posterPath, CancellationToken ct = default);

    Task UpdateFactsAsync(string itemId, int runtimeMinutes, double? voteAverage, CancellationToken ct = default);

    Task<IReadOnlyList<WatchlistItem>> ListMissingFactsAsync(int limit, CancellationToken ct = default);

    Task<IReadOnlyList<TrackedTitle>> ListTrackedTitlesAsync(CancellationToken ct = default);

    Task<IReadOnlyList<string>> ListUserIdsWithTitleAsync(MovieListTitle title, CancellationToken ct = default);

    Task<IReadOnlyList<SharedWatchlistTitle>> ListSharedTitlesAsync(
        IReadOnlyCollection<string> userIds,
        int minUsers,
        CancellationToken ct = default);
}

public sealed record SharedWatchlistTitle(WatchlistItem Latest, IReadOnlyList<string> UserIds)
{
    public MovieListTitle Key => new(Latest.TmdbId, Latest.MediaType);
}

public sealed record TrackedTitle(int TmdbId, MovieMediaType MediaType, string Title)
{
    public MovieListTitle Key => new(TmdbId, MediaType);
}
