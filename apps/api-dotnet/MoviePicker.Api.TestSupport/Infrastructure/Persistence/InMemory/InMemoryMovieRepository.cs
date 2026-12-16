using System.Collections.Concurrent;
using System.Linq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.Posters;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryMovieRepository : IMovieRepository
{
    private readonly ConcurrentDictionary<string, Movie> _byId = new();
    private readonly ConcurrentDictionary<string, List<Movie>> _byEventId = new();
    private readonly IVoteRepository? _votes;

    public InMemoryMovieRepository(IVoteRepository? votes = null)
    {
        _votes = votes;
    }

    public Task<Movie?> GetByIdAsync(string movieId, CancellationToken ct = default) =>
        Task.FromResult(_byId.TryGetValue(movieId, out var m) ? m : null);

    public Task<IReadOnlyList<Movie>> ListByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default)
    {
        if (movieIds.Count == 0)
            return Task.FromResult<IReadOnlyList<Movie>>(Array.Empty<Movie>());

        var ids = movieIds.Where(id => !string.IsNullOrWhiteSpace(id)).ToHashSet();
        var list = _byId.Values.Where(m => ids.Contains(m.Id)).ToList();
        return Task.FromResult<IReadOnlyList<Movie>>(list);
    }

    public Task<IReadOnlyList<MovieListTitle>> ListTitlesByIdsAsync(
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default)
    {
        var ids = movieIds.Where(id => !string.IsNullOrWhiteSpace(id)).ToHashSet();
        IReadOnlyList<MovieListTitle> titles =
        [
            .. _byId.Values.Where(m => ids.Contains(m.Id)).Select(m => new MovieListTitle(m.TmdbId, m.MediaType))
        ];
        return Task.FromResult(titles);
    }

    public Task<Movie?> GetByIdAndEventIdAsync(string movieId, string eventId, CancellationToken ct = default)
    {
        if (_byId.TryGetValue(movieId, out var m) && m.EventId == eventId)
            return Task.FromResult<Movie?>(m);
        return Task.FromResult<Movie?>(null);
    }

    public Task<IReadOnlyList<Movie>> ListByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        var list = _byEventId.GetOrAdd(eventId, _ => []);
        lock (list)
        {
            return Task.FromResult<IReadOnlyList<Movie>>(
                list.Take(EventConfig.MaxMoviesPerEventCap).ToList());
        }
    }

    public Task<IReadOnlyList<Movie>> ListByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        CancellationToken ct = default)
    {
        var movies = new List<Movie>();
        foreach (var eventId in eventIds.Distinct())
        {
            if (!_byEventId.TryGetValue(eventId, out var list))
                continue;
            lock (list)
            {
                movies.AddRange(list.Take(EventConfig.MaxMoviesPerEventCap));
            }
        }
        return Task.FromResult<IReadOnlyList<Movie>>(movies);
    }

    public async Task<IReadOnlyList<EventMoviePreview>> ListTopVotedByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        int perEvent,
        CancellationToken ct = default)
    {
        var movies = await ListByEventIdsAsync(eventIds, ct);
        if (movies.Count == 0 || perEvent <= 0)
            return [];

        var scores = _votes is null
            ? new Dictionary<string, VoteScoreAggregate>()
            : await _votes.AggregateScoresByMovieIdsAsync(movies.Select(m => m.Id).ToList(), ct);
        return movies
            .GroupBy(m => m.EventId, StringComparer.Ordinal)
            .SelectMany(perNight => perNight
                .OrderByDescending(m => scores.TryGetValue(m.Id, out var aggregate) ? aggregate.Score : 0)
                .ThenBy(m => m.Id, StringComparer.Ordinal)
                .Take(perEvent))
            .Select(m => new EventMoviePreview(m.EventId, m.Title, m.PosterPath))
            .ToList();
    }

    public Task<IReadOnlyList<Movie>> ListByEventIdsAndTmdbIdAsync(
        IReadOnlyCollection<string> eventIds,
        int tmdbId,
        MovieMediaType mediaType,
        CancellationToken ct = default)
    {
        var movies = new List<Movie>();
        foreach (var eventId in eventIds.Distinct())
        {
            if (!_byEventId.TryGetValue(eventId, out var list))
                continue;
            lock (list)
            {
                movies.AddRange(list.Where(m => m.TmdbId == tmdbId && m.MediaType == mediaType));
            }
        }
        return Task.FromResult<IReadOnlyList<Movie>>(movies);
    }

    public Task<bool> ExistsByEventAndTmdbIdAsync(
        string eventId,
        int tmdbId,
        MovieMediaType mediaType,
        CancellationToken ct = default)
    {
        var list = _byEventId.GetOrAdd(eventId, _ => []);
        lock (list)
        {
            return Task.FromResult(list.Any(m => m.TmdbId == tmdbId && m.MediaType == mediaType));
        }
    }

    public Task<bool> ExistsByEventAndTitleCaseInsensitiveAsync(string eventId, string title, string? year, CancellationToken ct = default)
    {
        var list = _byEventId.GetOrAdd(eventId, _ => []);
        var t = title.Trim();
        var y = MovieYear.Normalize(year);
        lock (list)
        {
            return Task.FromResult(list.Any(m =>
                string.Equals(m.Title, t, StringComparison.OrdinalIgnoreCase) && IsStoredYear(m.Year, y)));
        }
    }

    private static bool IsStoredYear(string? storedYear, string? normalizedYear) =>
        normalizedYear is null ? string.IsNullOrEmpty(storedYear) : storedYear == normalizedYear;

    public Task<int> CountByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default)
    {
        var list = _byEventId.GetOrAdd(eventId, _ => []);
        lock (list)
        {
            var n = list.Count(m => m.ParticipantId == participantId);
            return Task.FromResult(n);
        }
    }

    public Task<Movie> InsertAsync(Movie movie, CancellationToken ct = default)
    {
        var id = string.IsNullOrEmpty(movie.Id) ? Guid.NewGuid().ToString("N")[..24] : movie.Id;
        var created = movie with { Id = id };
        var list = _byEventId.GetOrAdd(created.EventId, _ => []);
        lock (list)
        {
            if (list.Exists(m => m.TmdbId == created.TmdbId && m.MediaType == created.MediaType))
                throw Errors.MovieAlreadyProposed();
            list.Add(created);
        }

        _byId[id] = created;
        return Task.FromResult(created);
    }

    public Task<Movie> InsertWithUntimedIdAsync(Movie movie, CancellationToken ct = default) =>
        InsertAsync(movie with { Id = string.Empty }, ct);

    public Task<long> DeleteByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default)
    {
        long deleted = 0;
        foreach (var movieId in movieIds)
        {
            if (Remove(movieId))
                deleted++;
        }
        return Task.FromResult(deleted);
    }

    private bool Remove(string movieId)
    {
        if (!_byId.TryRemove(movieId, out var m))
            return false;

        if (_byEventId.TryGetValue(m.EventId, out var list))
        {
            lock (list) { list.RemoveAll(x => x.Id == movieId); }
        }
        return true;
    }

    public Task UpdatePitchNoteAsync(string movieId, string? pitchNote, CancellationToken ct = default)
    {
        if (!_byId.TryGetValue(movieId, out var existing))
            return Task.CompletedTask;

        var updated = existing with { PitchNote = pitchNote, UpdatedAt = DateTimeOffset.UtcNow };
        _byId[movieId] = updated;

        if (_byEventId.TryGetValue(existing.EventId, out var list))
        {
            lock (list)
            {
                var idx = list.FindIndex(m => m.Id == movieId);
                if (idx >= 0) list[idx] = updated;
            }
        }

        return Task.CompletedTask;
    }

    public Task UpdateWheelExclusionAsync(string movieId, bool excluded, CancellationToken ct = default)
    {
        if (!_byId.TryGetValue(movieId, out var existing))
            return Task.CompletedTask;

        var updated = existing with { ExcludedFromWheel = excluded, UpdatedAt = DateTimeOffset.UtcNow };
        _byId[movieId] = updated;

        if (_byEventId.TryGetValue(existing.EventId, out var list))
        {
            lock (list)
            {
                var idx = list.FindIndex(m => m.Id == movieId);
                if (idx >= 0) list[idx] = updated;
            }
        }

        return Task.CompletedTask;
    }

    public Task UpdateGenresAsync(string movieId, IReadOnlyList<int> genreIds, CancellationToken ct = default)
    {
        if (!_byId.TryGetValue(movieId, out var existing))
            return Task.CompletedTask;

        var updated = existing with { GenreIds = genreIds.ToList(), UpdatedAt = DateTimeOffset.UtcNow };
        _byId[movieId] = updated;

        if (_byEventId.TryGetValue(existing.EventId, out var list))
        {
            lock (list)
            {
                var idx = list.FindIndex(m => m.Id == movieId);
                if (idx >= 0) list[idx] = updated;
            }
        }

        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<Movie>> ListByParticipantIdsAsync(
        IReadOnlyCollection<string> participantIds,
        CancellationToken ct = default)
    {
        if (participantIds.Count == 0)
            return Task.FromResult<IReadOnlyList<Movie>>(Array.Empty<Movie>());

        var set = participantIds.Where(id => !string.IsNullOrWhiteSpace(id)).ToHashSet();
        if (set.Count == 0)
            return Task.FromResult<IReadOnlyList<Movie>>(Array.Empty<Movie>());

        var list = _byId.Values.Where(m => set.Contains(m.ParticipantId)).ToList();
        return Task.FromResult<IReadOnlyList<Movie>>(list);
    }

    public Task<IReadOnlyList<Movie>> ListWithLegacyPosterPathAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return Task.FromResult<IReadOnlyList<Movie>>(Array.Empty<Movie>());

        var list = _byId.Values
            .Where(m => TmdbPosterUrlNormalizer.TryParsePosterKey(m.PosterPath, out _))
            .Take(limit)
            .ToList();
        return Task.FromResult<IReadOnlyList<Movie>>(list);
    }

    public Task UpdatePosterPathAsync(string movieId, string? posterPath, CancellationToken ct = default)
    {
        if (!_byId.TryGetValue(movieId, out var existing))
            return Task.CompletedTask;

        var updated = existing with { PosterPath = posterPath, UpdatedAt = DateTimeOffset.UtcNow };
        _byId[movieId] = updated;

        if (_byEventId.TryGetValue(existing.EventId, out var list))
        {
            lock (list)
            {
                var idx = list.FindIndex(m => m.Id == movieId);
                if (idx >= 0) list[idx] = updated;
            }
        }

        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<Movie>> ListMissingGenresAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return Task.FromResult<IReadOnlyList<Movie>>(Array.Empty<Movie>());

        var list = _byId.Values.Where(m => m.GenreIds.Count == 0).Take(limit).ToList();
        return Task.FromResult<IReadOnlyList<Movie>>(list);
    }

    public Task<IReadOnlyList<string>> ListIdsByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default)
    {
        var list = _byEventId.GetOrAdd(eventId, _ => []);
        lock (list)
        {
            var ids = list
                .Where(m => m.ParticipantId == participantId)
                .Select(m => m.Id)
                .ToList();
            return Task.FromResult<IReadOnlyList<string>>(ids);
        }
    }

    public Task<int> CountByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        if (!_byEventId.TryGetValue(eventId, out var list))
            return Task.FromResult(0);
        lock (list) { return Task.FromResult(list.Count); }
    }

    public Task<IReadOnlyList<ProposedMovieRanking>> ListMostProposedAsync(
        int minEventCount,
        DateTimeOffset proposedSince,
        int limit,
        CancellationToken ct = default)
    {
        if (limit <= 0)
            return Task.FromResult<IReadOnlyList<ProposedMovieRanking>>([]);

        var threshold = Math.Max(minEventCount, 1);
        var ranking = _byId.Values
            .Where(m => m.CreatedAt >= proposedSince)
            .GroupBy(m => (m.TmdbId, m.MediaType))
            .Select(group => new
            {
                Group = group,
                EventCount = group.Select(m => m.EventId).Distinct().Count(),
            })
            .Where(row => row.EventCount >= threshold)
            .OrderByDescending(row => row.EventCount)
            .ThenBy(row => row.Group.Key.TmdbId)
            .Take(limit)
            .Select(row =>
            {
                var first = row.Group.First();
                return new ProposedMovieRanking(
                    first.TmdbId,
                    first.MediaType,
                    first.Title,
                    first.Year,
                    first.PosterPath,
                    first.GenreIds,
                    row.EventCount);
            })
            .ToList();

        return Task.FromResult<IReadOnlyList<ProposedMovieRanking>>(ranking);
    }

    public Task<IReadOnlyDictionary<string, int>> CountByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        CancellationToken ct = default)
    {
        var map = eventIds.Distinct().ToDictionary(id => id, _ => 0);
        foreach (var id in map.Keys.ToList())
        {
            if (_byEventId.TryGetValue(id, out var list))
            {
                lock (list) { map[id] = list.Count; }
            }
        }

        return Task.FromResult<IReadOnlyDictionary<string, int>>(map);
    }

    public Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(eventId))
            return Task.FromResult(0L);

        long count = 0;
        if (_byEventId.TryRemove(eventId, out var list))
        {
            lock (list)
            {
                count = list.Count;
                foreach (var m in list)
                    _byId.TryRemove(m.Id, out _);
            }
        }

        return Task.FromResult(count);
    }
}
