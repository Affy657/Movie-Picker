using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;

public sealed class GroupWatchlistReader
{
    private readonly IEventRepository _events;
    private readonly IMovieRepository _movies;
    private readonly TimeProvider _clock;

    public GroupWatchlistReader(IEventRepository events, IMovieRepository movies, TimeProvider clock)
    {
        _events = events;
        _movies = movies;
        _clock = clock;
    }

    public async Task<GroupWatchlist> ReadAsync(FriendGroup group, CancellationToken ct)
    {
        if (group.Watchlist.Count == 0)
            return GroupWatchlist.Empty;

        var lastSeen = await LastWatchedTogetherAsync(group, ct);
        if (lastSeen.Count == 0)
            return new GroupWatchlist(group.Watchlist, []);

        bool SeenTogether(MovieListItem item) =>
            lastSeen.TryGetValue(new MovieListTitle(item.TmdbId, item.MediaType), out var pickedAt) && pickedAt >= item.AddedAt;

        return new GroupWatchlist(
            [.. group.Watchlist.Where(item => !SeenTogether(item))],
            [.. group.Watchlist.Where(SeenTogether)]);
    }

    public async Task<IReadOnlyDictionary<MovieListTitle, DateTimeOffset>> LastWatchedTogetherAsync(FriendGroup group, CancellationToken ct)
    {
        var nights = await _events.ListLatestHeldByGroupIdAsync(
            group.Id,
            _clock.GetUtcNow(),
            FriendGroupNightsReader.PastNightsShown,
            ct);
        var winners = nights.Where(group.KeepsNight).SelectMany(night => night.Winners).ToList();
        if (winners.Count == 0)
            return new Dictionary<MovieListTitle, DateTimeOffset>();

        var films = (await _movies.ListByIdsAsync([.. winners.Select(winner => winner.MovieId).Distinct(StringComparer.Ordinal)], ct))
            .ToDictionary(film => film.Id, film => new MovieListTitle(film.TmdbId, film.MediaType), StringComparer.Ordinal);
        return winners
            .Where(winner => films.ContainsKey(winner.MovieId))
            .GroupBy(winner => films[winner.MovieId])
            .ToDictionary(seen => seen.Key, seen => seen.Max(winner => winner.PickedAt));
    }
}

public sealed record GroupWatchlist(IReadOnlyList<MovieListItem> Visible, IReadOnlyList<MovieListItem> SeenTogether)
{
    public static readonly GroupWatchlist Empty = new([], []);

    public MovieListItem? Find(MovieListTitle title) =>
        Visible.FirstOrDefault(item => item.TmdbId == title.TmdbId && item.MediaType == title.MediaType);

    public IEnumerable<MovieListItem> LatestFirst() => Visible.OrderByDescending(item => item.AddedAt);
}
