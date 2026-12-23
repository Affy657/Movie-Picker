using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public enum LetterboxdWatchlistWrite
{
    Added,
    Relinked,
    AlreadyWatched,
    NoLongerInCatalog
}

public sealed class LetterboxdWatchlistWriter
{
    private readonly IWatchlistRepository _watchlist;
    private readonly IWatchedTitleRepository _watchedTitles;
    private readonly IAddToWatchlistHandler _addToWatchlist;
    private readonly IParticipantRepository _participants;
    private readonly IEventRepository _events;
    private readonly IMovieRepository _movies;
    private readonly ILogger<LetterboxdWatchlistWriter> _logger;

    public LetterboxdWatchlistWriter(
        IWatchlistRepository watchlist,
        IWatchedTitleRepository watchedTitles,
        IAddToWatchlistHandler addToWatchlist,
        IParticipantRepository participants,
        IEventRepository events,
        IMovieRepository movies,
        ILogger<LetterboxdWatchlistWriter> logger)
    {
        _watchlist = watchlist;
        _watchedTitles = watchedTitles;
        _addToWatchlist = addToWatchlist;
        _participants = participants;
        _events = events;
        _movies = movies;
        _logger = logger;
    }

    public Pass Open(string userId, IEnumerable<WatchlistItem> items) => new(this, userId, items);

    public sealed class Pass
    {
        private readonly LetterboxdWatchlistWriter _writer;
        private readonly string _userId;
        private readonly HashSet<(int TmdbId, MovieMediaType MediaType)> _known;
        private HashSet<(int TmdbId, MovieMediaType MediaType)>? _alreadyWatched;

        internal Pass(LetterboxdWatchlistWriter writer, string userId, IEnumerable<WatchlistItem> items)
        {
            _writer = writer;
            _userId = userId;
            _known = items.Select(item => (item.TmdbId, item.MediaType)).ToHashSet();
        }

        public async Task<LetterboxdWatchlistWrite> WriteAsync(string slug, TmdbSearchItem title, CancellationToken ct)
        {
            var key = (title.Id, title.MediaType);
            if (_known.Contains(key))
            {
                await _writer._watchlist.SetLetterboxdSlugAsync(_userId, title.Id, title.MediaType, slug, ct);
                return LetterboxdWatchlistWrite.Relinked;
            }

            _alreadyWatched ??= await _writer.AlreadyWatchedAsync(_userId, ct);
            if (_alreadyWatched.Contains(key))
                return LetterboxdWatchlistWrite.AlreadyWatched;

            if (!await _writer._addToWatchlist.TryAddKnownTitleAsync(_userId, LetterboxdTitleRequests.ToWatchlist(title, slug), ct))
            {
                _writer._logger.LogInformation("Letterboxd watchlist film skipped, TMDB no longer knows {TmdbId}", title.Id);
                return LetterboxdWatchlistWrite.NoLongerInCatalog;
            }

            _known.Add(key);
            return LetterboxdWatchlistWrite.Added;
        }
    }

    private async Task<HashSet<(int TmdbId, MovieMediaType MediaType)>> AlreadyWatchedAsync(string userId, CancellationToken ct)
    {
        var atANightTask = WatchedAtAMovieNightAsync(userId, ct);
        var elsewhereTask = _watchedTitles.ListTitlesByOwnerAsync(userId, ct);
        await Task.WhenAll(atANightTask, elsewhereTask);
        var watched = await atANightTask;
        watched.UnionWith((await elsewhereTask).Select(title => (title.TmdbId, title.MediaType)));
        return watched;
    }

    private async Task<HashSet<(int TmdbId, MovieMediaType MediaType)>> WatchedAtAMovieNightAsync(
        string userId,
        CancellationToken ct)
    {
        var eventIds = await _participants.ListDistinctEventIdsByUserIdAsync(userId, ct);
        if (eventIds.Count == 0)
            return [];

        var winnerIds = (await _events.ListByIdsAsync(eventIds, ct))
            .Where(e => e.WatchlistCleanedAt is not null)
            .SelectMany(e => e.GetWinnerMovieIds())
            .ToList();
        if (winnerIds.Count == 0)
            return [];

        return (await _movies.ListByIdsAsync(winnerIds, ct))
            .Select(m => (m.TmdbId, m.MediaType))
            .ToHashSet();
    }
}
