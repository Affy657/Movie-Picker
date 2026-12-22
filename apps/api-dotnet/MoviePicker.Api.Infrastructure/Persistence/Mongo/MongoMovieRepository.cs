using System.Linq;
using System.Text.RegularExpressions;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoMovieRepository : IMovieRepository
{
    private readonly TransactionalCollection<MovieDocument> _collection;

    public MongoMovieRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<MovieDocument>("movies");
    }

    public async Task<Movie?> GetByIdAsync(string movieId, CancellationToken ct = default)
    {
        if (!MongoObjectIds.IsValid(movieId))
            return null;

        var doc = await _collection.Find(x => x.Id == movieId).FirstOrDefaultAsync(ct);
        return doc is null ? null : MovieMapper.ToDomain(doc);
    }

    public async Task<IReadOnlyList<Movie>> ListByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default)
    {
        if (movieIds.Count == 0)
            return [];

        var ids = movieIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (ids.Count == 0)
            return [];

        var docs = await _collection.Find(x => ids.Contains(x.Id)).ToListAsync(ct);
        return docs.ConvertAll(MovieMapper.ToDomain);
    }

    public async Task<IReadOnlyList<MovieListTitle>> ListTitlesByIdsAsync(
        IReadOnlyCollection<string> movieIds,
        CancellationToken ct = default)
    {
        var ids = movieIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (ids.Count == 0)
            return [];

        var rows = await _collection
            .Find(x => ids.Contains(x.Id))
            .Project(x => new { x.TmdbId, x.MediaType })
            .ToListAsync(ct);
        return rows.ConvertAll(row => new MovieListTitle(row.TmdbId, MovieMapper.ParseMediaType(row.MediaType)));
    }

    public async Task<Movie?> GetByIdAndEventIdAsync(string movieId, string eventId, CancellationToken ct = default)
    {
        if (!MongoObjectIds.IsValid(movieId))
            return null;

        var doc = await _collection.Find(x => x.Id == movieId && x.EventId == eventId).FirstOrDefaultAsync(ct);
        return doc is null ? null : MovieMapper.ToDomain(doc);
    }

    public async Task<IReadOnlyList<Movie>> ListByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        var list = await _collection
            .Find(x => x.EventId == eventId)
            .SortBy(x => x.Id)
            .Limit(EventConfig.MaxMoviesPerEventCap)
            .ToListAsync(ct);
        return list.ConvertAll(MovieMapper.ToDomain);
    }

    public async Task<IReadOnlyList<Movie>> ListByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        CancellationToken ct = default)
    {
        if (eventIds.Count == 0)
            return [];

        var list = await _collection
            .Find(Builders<MovieDocument>.Filter.In(x => x.EventId, eventIds))
            .SortBy(x => x.Id)
            .Limit(EventConfig.MaxMoviesPerEventCap * eventIds.Count)
            .ToListAsync(ct);
        return list.ConvertAll(MovieMapper.ToDomain);
    }

    public async Task<IReadOnlyList<EventMoviePreview>> ListTopVotedByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        int perEvent,
        CancellationToken ct = default)
    {
        var ids = MongoObjectIds.ParseValid(eventIds);
        if (ids.Count == 0 || perEvent <= 0)
            return [];

        var pipeline = new[]
        {
            new BsonDocument("$match", new BsonDocument("eventId", new BsonDocument("$in", ids))),
            new BsonDocument(
                "$project",
                new BsonDocument { { "eventId", 1 }, { "title", 1 }, { "posterPath", 1 } }),
            new BsonDocument(
                "$lookup",
                new BsonDocument
                {
                    { "from", MongoVoteRepository.CollectionName },
                    { "localField", "_id" },
                    { "foreignField", "movieId" },
                    {
                        "pipeline",
                        new BsonArray
                        {
                            new BsonDocument(
                                "$group",
                                new BsonDocument { { "_id", BsonNull.Value }, { "score", new BsonDocument("$sum", "$value") } })
                        }
                    },
                    { "as", "votes" }
                }),
            new BsonDocument(
                "$set",
                new BsonDocument(
                    "score",
                    new BsonDocument("$ifNull", new BsonArray { new BsonDocument("$first", "$votes.score"), 0 }))),
            new BsonDocument(
                "$group",
                new BsonDocument
                {
                    { "_id", "$eventId" },
                    {
                        "top",
                        new BsonDocument(
                            "$topN",
                            new BsonDocument
                            {
                                { "n", perEvent },
                                { "sortBy", new BsonDocument { { "score", -1 }, { "_id", 1 } } },
                                { "output", new BsonDocument { { "title", "$title" }, { "posterPath", "$posterPath" } } }
                            })
                    }
                }),
            new BsonDocument("$unwind", "$top")
        };

        using var cursor = await _collection.AggregateAsync<BsonDocument>(pipeline, cancellationToken: ct);
        var rows = await cursor.ToListAsync(ct);
        return rows.ConvertAll(row =>
        {
            var top = row["top"].AsBsonDocument;
            var posterPath = top.GetValue("posterPath", BsonNull.Value);
            return new EventMoviePreview(
                row["_id"].AsObjectId.ToString(),
                top.GetValue("title", string.Empty).AsString,
                posterPath.IsString ? posterPath.AsString : null);
        });
    }

    public async Task<IReadOnlyList<Movie>> ListByEventIdsAndTmdbIdAsync(
        IReadOnlyCollection<string> eventIds,
        int tmdbId,
        MovieMediaType mediaType,
        CancellationToken ct = default)
    {
        if (eventIds.Count == 0)
            return [];

        var filter = Builders<MovieDocument>.Filter.And(
            Builders<MovieDocument>.Filter.In(x => x.EventId, eventIds.Distinct()),
            Builders<MovieDocument>.Filter.Eq(x => x.TmdbId, tmdbId));
        var docs = await _collection.Find(filter).SortBy(x => x.Id).ToListAsync(ct);
        return docs.ConvertAll(MovieMapper.ToDomain).FindAll(movie => movie.MediaType == mediaType);
    }

    public async Task<bool> ExistsByEventAndTmdbIdAsync(
        string eventId,
        int tmdbId,
        MovieMediaType mediaType,
        CancellationToken ct = default)
    {
        var mediaTypeValue = MovieMapper.MediaTypeToString(mediaType);
        var filter = Builders<MovieDocument>.Filter.And(
            Builders<MovieDocument>.Filter.Eq(x => x.EventId, eventId),
            Builders<MovieDocument>.Filter.Eq(x => x.TmdbId, tmdbId),
            mediaType == MovieMediaType.Movie
                ? Builders<MovieDocument>.Filter.Or(
                    Builders<MovieDocument>.Filter.Eq(x => x.MediaType, mediaTypeValue),
                    Builders<MovieDocument>.Filter.Exists(x => x.MediaType, false),
                    Builders<MovieDocument>.Filter.Eq(x => x.MediaType, string.Empty))
                : Builders<MovieDocument>.Filter.Eq(x => x.MediaType, mediaTypeValue));
        var count = await _collection.CountDocumentsAsync(filter, cancellationToken: ct);
        return count > 0;
    }

    public async Task<bool> ExistsByEventAndTitleCaseInsensitiveAsync(string eventId, string title, string? year, CancellationToken ct = default)
    {
        var escaped = Regex.Escape(title);
        var normalizedYear = MovieYear.Normalize(year);
        var sameYear = normalizedYear is null
            ? Builders<MovieDocument>.Filter.In("year", new BsonValue[] { BsonNull.Value, string.Empty })
            : Builders<MovieDocument>.Filter.Eq(x => x.Year, normalizedYear);
        var filter = Builders<MovieDocument>.Filter.And(
            Builders<MovieDocument>.Filter.Eq(x => x.EventId, eventId),
            Builders<MovieDocument>.Filter.Regex(x => x.Title, new BsonRegularExpression($"^{escaped}$", "i")),
            sameYear);
        var count = await _collection.CountDocumentsAsync(filter, cancellationToken: ct);
        return count > 0;
    }

    public async Task<int> CountByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default)
    {
        var count = await _collection.CountDocumentsAsync(
            x => x.EventId == eventId && x.ParticipantId == participantId,
            cancellationToken: ct);
        return (int)count;
    }

    public async Task<Movie> InsertAsync(Movie movie, CancellationToken ct = default)
    {
        var doc = MovieMapper.ToDocument(movie);
        if (string.IsNullOrEmpty(doc.Id))
            doc.Id = ObjectId.GenerateNewId().ToString();
        try
        {
            await _collection.InsertOneAsync(doc, cancellationToken: ct);
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            throw Errors.MovieAlreadyProposed();
        }

        return MovieMapper.ToDomain(doc);
    }

    public Task<Movie> InsertWithUntimedIdAsync(Movie movie, CancellationToken ct = default) =>
        InsertAsync(movie with { Id = MongoObjectIds.NewUntimed() }, ct);

    public async Task<long> DeleteByIdsAsync(IReadOnlyCollection<string> movieIds, CancellationToken ct = default)
    {
        if (movieIds.Count == 0)
            return 0;
        var result = await _collection.DeleteManyAsync(
            Builders<MovieDocument>.Filter.In(x => x.Id, movieIds),
            ct);
        return result.DeletedCount;
    }

    public async Task UpdatePitchNoteAsync(string movieId, string? pitchNote, CancellationToken ct = default)
    {
        var update = Builders<MovieDocument>.Update
            .Set(x => x.PitchNote, pitchNote)
            .Set(x => x.UpdatedAt, DateTime.UtcNow);
        var result = await _collection.UpdateOneAsync(x => x.Id == movieId, update, cancellationToken: ct);
        if (result.ModifiedCount == 0)
            throw Errors.MovieNotFound();
    }

    public async Task UpdateWheelExclusionAsync(string movieId, bool excluded, CancellationToken ct = default)
    {
        var update = Builders<MovieDocument>.Update
            .Set(x => x.ExcludedFromWheel, excluded)
            .Set(x => x.UpdatedAt, DateTime.UtcNow);
        var result = await _collection.UpdateOneAsync(x => x.Id == movieId, update, cancellationToken: ct);
        if (result.MatchedCount == 0)
            throw Errors.MovieNotFound();
    }

    public async Task UpdateGenresAsync(string movieId, IReadOnlyList<int> genreIds, CancellationToken ct = default)
    {
        var value = genreIds.Count > 0 ? genreIds.ToList() : null;
        var update = Builders<MovieDocument>.Update
            .Set(x => x.GenreIds, value)
            .Set(x => x.UpdatedAt, DateTime.UtcNow);
        await _collection.UpdateOneAsync(x => x.Id == movieId, update, cancellationToken: ct);
    }

    public async Task<IReadOnlyList<Movie>> ListByParticipantIdsAsync(
        IReadOnlyCollection<string> participantIds,
        CancellationToken ct = default)
    {
        if (participantIds.Count == 0)
            return [];

        var ids = participantIds.Where(id => !string.IsNullOrWhiteSpace(id)).Distinct().ToList();
        if (ids.Count == 0)
            return [];

        var filter = Builders<MovieDocument>.Filter.In(x => x.ParticipantId, ids);
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return docs.ConvertAll(MovieMapper.ToDomain);
    }

    public async Task<IReadOnlyList<Movie>> ListWithLegacyPosterPathAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return [];

        var filter = Builders<MovieDocument>.Filter.Regex(x => x.PosterPath, LegacyPosterPaths.Pattern);
        var docs = await _collection.Find(filter).Limit(limit).ToListAsync(ct);
        return docs.ConvertAll(MovieMapper.ToDomain);
    }

    public async Task UpdatePosterPathAsync(string movieId, string? posterPath, CancellationToken ct = default)
    {
        var update = Builders<MovieDocument>.Update
            .Set(x => x.PosterPath, posterPath)
            .Set(x => x.UpdatedAt, DateTime.UtcNow);
        await _collection.UpdateOneAsync(x => x.Id == movieId, update, cancellationToken: ct);
    }

    public async Task<IReadOnlyList<Movie>> ListMissingGenresAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return [];

        var filter = Builders<MovieDocument>.Filter.Or(
            Builders<MovieDocument>.Filter.Exists(x => x.GenreIds, false),
            Builders<MovieDocument>.Filter.Eq(x => x.GenreIds, null),
            Builders<MovieDocument>.Filter.Size(x => x.GenreIds, 0));
        var docs = await _collection.Find(filter).Limit(limit).ToListAsync(ct);
        return docs.ConvertAll(MovieMapper.ToDomain);
    }

    public async Task<IReadOnlyList<string>> ListIdsByEventAndParticipantAsync(string eventId, string participantId, CancellationToken ct = default)
    {
        var ids = await _collection
            .Find(x => x.EventId == eventId && x.ParticipantId == participantId)
            .Project(x => x.Id)
            .ToListAsync(ct);
        return ids;
    }

    public async Task<int> CountByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        var c = await _collection.CountDocumentsAsync(x => x.EventId == eventId, cancellationToken: ct);
        return (int)c;
    }

    public async Task<IReadOnlyDictionary<string, int>> CountByEventIdsAsync(
        IReadOnlyCollection<string> eventIds,
        CancellationToken ct = default)
    {
        if (eventIds.Count == 0)
            return new Dictionary<string, int>();

        var filter = Builders<MovieDocument>.Filter.In(x => x.EventId, eventIds);
        var groups = await _collection.Aggregate()
            .Match(filter)
            .Group(doc => doc.EventId, g => new { EventId = g.Key, Count = g.Count() })
            .ToListAsync(ct);

        var map = eventIds.Distinct().ToDictionary(id => id, _ => 0);
        foreach (var row in groups)
            map[row.EventId] = row.Count;
        return map;
    }

    public async Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(eventId))
            return 0;

        var res = await _collection.DeleteManyAsync(x => x.EventId == eventId, ct);
        return res.IsAcknowledged ? res.DeletedCount : 0;
    }

    private sealed class MovieInEventKey
    {
        public int TmdbId { get; set; }
        public string MediaType { get; set; } = string.Empty;
        public string EventId { get; set; } = string.Empty;
    }

    private sealed class MovieKey
    {
        public int TmdbId { get; set; }
        public string MediaType { get; set; } = string.Empty;
    }

    private sealed class MovieInEventRow
    {
        public MovieInEventKey Key { get; set; } = new();
        public string Title { get; set; } = string.Empty;
        public string Year { get; set; } = string.Empty;
        public string? PosterPath { get; set; }
        public List<int>? GenreIds { get; set; }
    }

    private sealed class ProposedMovieRow
    {
        public MovieKey Key { get; set; } = new();
        public int EventCount { get; set; }
        public string Title { get; set; } = string.Empty;
        public string Year { get; set; } = string.Empty;
        public string? PosterPath { get; set; }
        public List<int>? GenreIds { get; set; }
    }

    private static readonly BsonDocument NormalizeMediaTypeStage = new(
        "$set",
        new BsonDocument(
            "mediaType",
            new BsonDocument("$toLower", new BsonDocument("$trim", new BsonDocument("input", "$mediaType")))));

    public async Task<IReadOnlyList<ProposedMovieRanking>> ListMostProposedAsync(
        int minEventCount,
        DateTimeOffset proposedSince,
        int limit,
        CancellationToken ct = default)
    {
        if (limit <= 0)
            return [];

        var threshold = Math.Max(minEventCount, 1);
        var since = proposedSince.UtcDateTime;
        var rows = await _collection.Aggregate()
            .Match(doc => doc.CreatedAt >= since)
            .AppendStage<MovieDocument>(NormalizeMediaTypeStage)
            .Group(
                doc => new MovieInEventKey
                {
                    TmdbId = doc.TmdbId,
                    MediaType = doc.MediaType == MovieMapper.StoredTvMediaType
                        ? MovieMapper.StoredTvMediaType
                        : MovieMapper.StoredMovieMediaType,
                    EventId = doc.EventId,
                },
                g => new MovieInEventRow
                {
                    Key = g.Key,
                    Title = g.First().Title,
                    Year = g.First().Year,
                    PosterPath = g.First().PosterPath,
                    GenreIds = g.First().GenreIds,
                })
            .Group(
                row => new MovieKey { TmdbId = row.Key.TmdbId, MediaType = row.Key.MediaType },
                g => new ProposedMovieRow
                {
                    Key = g.Key,
                    EventCount = g.Count(),
                    Title = g.First().Title,
                    Year = g.First().Year,
                    PosterPath = g.First().PosterPath,
                    GenreIds = g.First().GenreIds,
                })
            .Match(row => row.EventCount >= threshold)
            .SortByDescending(row => row.EventCount)
            .ThenBy(row => row.Key.TmdbId)
            .Limit(limit)
            .ToListAsync(ct);

        return rows
            .Select(row => new ProposedMovieRanking(
                row.Key.TmdbId,
                MovieMapper.ParseMediaType(row.Key.MediaType),
                row.Title,
                row.Year,
                row.PosterPath,
                row.GenreIds ?? [],
                row.EventCount))
            .ToList();
    }
}
