using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoWatchlistRepository : IWatchlistRepository
{
    private readonly TransactionalCollection<WatchlistItemDocument> _collection;

    public MongoWatchlistRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<WatchlistItemDocument>("watchlist");
    }

    public async Task<IReadOnlyList<WatchlistItem>> ListByUserIdAsync(string userId, int limit = 500, CancellationToken ct = default)
    {
        var docs = await _collection
            .Find(x => x.UserId == userId)
            .SortByDescending(x => x.CreatedAt)
            .Limit(limit)
            .ToListAsync(ct);
        return docs.ConvertAll(ToDomain);
    }

    public async Task<IReadOnlyList<WatchlistItem>> ListPageByUserIdAsync(
        string userId,
        int skip,
        int take,
        CancellationToken ct = default)
    {
        var docs = await _collection
            .Find(x => x.UserId == userId)
            .SortByDescending(x => x.CreatedAt)
            .Skip(skip)
            .Limit(take)
            .ToListAsync(ct);
        return docs.ConvertAll(ToDomain);
    }

    public Task<long> CountByUserIdAsync(string userId, CancellationToken ct = default) =>
        _collection.CountDocumentsAsync(x => x.UserId == userId, cancellationToken: ct);

    public Task<long> CountLinkedToLetterboxdAsync(string userId, CancellationToken ct = default) =>
        _collection.CountDocumentsAsync(
            x => x.UserId == userId && x.LetterboxdSlug != null && x.LetterboxdSlug != string.Empty,
            cancellationToken: ct);

    public async Task<WatchlistItem?> GetOneAsync(string userId, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default)
    {
        var mediaTypeValue = MovieMapper.MediaTypeToString(mediaType);
        var doc = await _collection
            .Find(x => x.UserId == userId && x.TmdbId == tmdbId && x.MediaType == mediaTypeValue)
            .FirstOrDefaultAsync(ct);
        return doc is null ? null : ToDomain(doc);
    }

    public async Task<bool> AddAsync(WatchlistItem item, CancellationToken ct = default)
    {
        var doc = new WatchlistItemDocument
        {
            Id = ObjectId.GenerateNewId().ToString(),
            UserId = item.UserId,
            TmdbId = item.TmdbId,
            MediaType = MovieMapper.MediaTypeToString(item.MediaType),
            Title = item.Title,
            Year = item.Year,
            PosterPath = item.PosterPath,
            VoteAverage = item.VoteAverage,
            RuntimeMinutes = item.RuntimeMinutes,
            LetterboxdSlug = item.LetterboxdSlug,
            GenreIds = item.GenreIds is { Count: > 0 } ? item.GenreIds.ToList() : null,
            CreatedAt = item.CreatedAt == default ? DateTime.UtcNow : item.CreatedAt.UtcDateTime
        };
        try
        {
            await _collection.InsertOneAsync(doc, cancellationToken: ct);
            return true;
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            return false;
        }
    }

    public async Task<bool> RemoveAsync(string userId, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default)
    {
        var mediaTypeValue = MovieMapper.MediaTypeToString(mediaType);
        var res = await _collection.DeleteOneAsync(
            x => x.UserId == userId && x.TmdbId == tmdbId && x.MediaType == mediaTypeValue, ct);
        return res.IsAcknowledged && res.DeletedCount > 0;
    }

    public async Task<bool> SetLetterboxdSlugAsync(
        string userId,
        int tmdbId,
        MovieMediaType mediaType,
        string slug,
        CancellationToken ct = default)
    {
        var mediaTypeValue = MovieMapper.MediaTypeToString(mediaType);
        var res = await _collection.UpdateOneAsync(
            x => x.UserId == userId && x.TmdbId == tmdbId && x.MediaType == mediaTypeValue,
            Builders<WatchlistItemDocument>.Update.Set(x => x.LetterboxdSlug, slug),
            cancellationToken: ct);
        return res.IsAcknowledged && res.MatchedCount > 0;
    }

    public async Task<long> RemoveForUsersAsync(IReadOnlyCollection<string> userIds, int tmdbId, MovieMediaType mediaType, CancellationToken ct = default)
    {
        if (userIds.Count == 0)
            return 0;
        var mediaTypeValue = MovieMapper.MediaTypeToString(mediaType);
        var filter = Builders<WatchlistItemDocument>.Filter.And(
            Builders<WatchlistItemDocument>.Filter.In(x => x.UserId, userIds),
            Builders<WatchlistItemDocument>.Filter.Eq(x => x.TmdbId, tmdbId),
            Builders<WatchlistItemDocument>.Filter.Eq(x => x.MediaType, mediaTypeValue));
        var res = await _collection.DeleteManyAsync(filter, ct);
        return res.IsAcknowledged ? res.DeletedCount : 0;
    }

    public async Task<long> DeleteAllForUserAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return 0;
        var res = await _collection.DeleteManyAsync(x => x.UserId == userId, ct);
        return res.IsAcknowledged ? res.DeletedCount : 0;
    }

    public async Task UpdateGenresAsync(string itemId, IReadOnlyList<int> genreIds, CancellationToken ct = default)
    {
        var value = genreIds.Count > 0 ? genreIds.ToList() : null;
        var update = Builders<WatchlistItemDocument>.Update.Set(x => x.GenreIds, value);
        await _collection.UpdateOneAsync(x => x.Id == itemId, update, cancellationToken: ct);
    }

    public async Task<IReadOnlyList<WatchlistItem>> ListWithLegacyPosterPathAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return [];

        var filter = Builders<WatchlistItemDocument>.Filter.Regex(x => x.PosterPath, LegacyPosterPaths.Pattern);
        var docs = await _collection.Find(filter).Limit(limit).ToListAsync(ct);
        return docs.ConvertAll(ToDomain);
    }

    public async Task UpdatePosterPathAsync(string itemId, string? posterPath, CancellationToken ct = default)
    {
        var update = Builders<WatchlistItemDocument>.Update.Set(x => x.PosterPath, posterPath);
        await _collection.UpdateOneAsync(x => x.Id == itemId, update, cancellationToken: ct);
    }

    public async Task<IReadOnlyList<WatchlistItem>> ListMissingGenresAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return [];

        var filter = Builders<WatchlistItemDocument>.Filter.Or(
            Builders<WatchlistItemDocument>.Filter.Exists(x => x.GenreIds, false),
            Builders<WatchlistItemDocument>.Filter.Eq(x => x.GenreIds, null),
            Builders<WatchlistItemDocument>.Filter.Size(x => x.GenreIds, 0));
        var docs = await _collection.Find(filter).Limit(limit).ToListAsync(ct);
        return docs.ConvertAll(ToDomain);
    }

    public async Task UpdateFactsAsync(string itemId, int runtimeMinutes, double? voteAverage, CancellationToken ct = default)
    {
        var update = Builders<WatchlistItemDocument>.Update.Set(x => x.RuntimeMinutes, runtimeMinutes);
        if (voteAverage is not null)
            update = update.Set(x => x.VoteAverage, voteAverage);
        await _collection.UpdateOneAsync(x => x.Id == itemId, update, cancellationToken: ct);
    }

    public async Task<IReadOnlyList<WatchlistItem>> ListMissingFactsAsync(int limit, CancellationToken ct = default)
    {
        if (limit <= 0)
            return [];

        var filter = Builders<WatchlistItemDocument>.Filter.Or(
            Builders<WatchlistItemDocument>.Filter.Exists(x => x.RuntimeMinutes, false),
            Builders<WatchlistItemDocument>.Filter.Eq(x => x.RuntimeMinutes, null),
            Builders<WatchlistItemDocument>.Filter.Eq(x => x.RuntimeMinutes, 0),
            Builders<WatchlistItemDocument>.Filter.Exists(x => x.VoteAverage, false),
            Builders<WatchlistItemDocument>.Filter.Eq(x => x.VoteAverage, null));
        var docs = await _collection.Find(filter).Limit(limit).ToListAsync(ct);
        return docs.ConvertAll(ToDomain);
    }

    public async Task<IReadOnlyList<TrackedTitle>> ListTrackedTitlesAsync(CancellationToken ct = default)
    {
        var rows = await _collection.Aggregate()
            .Group(x => new { x.TmdbId, x.MediaType }, g => new { g.Key.TmdbId, g.Key.MediaType, g.First().Title })
            .ToListAsync(ct);
        return rows
            .Select(row => new TrackedTitle(row.TmdbId, MovieMapper.ParseMediaType(row.MediaType), row.Title))
            .DistinctBy(title => title.Key)
            .ToList();
    }

    public async Task<IReadOnlyList<string>> ListUserIdsWithTitleAsync(MovieListTitle title, CancellationToken ct = default)
    {
        var mediaTypeValue = MovieMapper.MediaTypeToString(title.MediaType);
        var userIds = await _collection
            .Find(x => x.TmdbId == title.TmdbId && x.MediaType == mediaTypeValue)
            .Project(x => x.UserId)
            .ToListAsync(ct);
        return userIds.Distinct(StringComparer.Ordinal).ToList();
    }

    public async Task<IReadOnlyList<SharedWatchlistTitle>> ListSharedTitlesAsync(
        IReadOnlyCollection<string> userIds,
        int minUsers,
        CancellationToken ct = default)
    {
        if (userIds.Count == 0 || userIds.Count < minUsers)
            return [];

        var rows = await _collection.Aggregate()
            .Match(Builders<WatchlistItemDocument>.Filter.In(x => x.UserId, userIds))
            .SortByDescending(x => x.CreatedAt)
            .Group(
                x => new TitleKey { TmdbId = x.TmdbId, MediaType = x.MediaType },
                g => new SharedTitleRow
                {
                    Latest = g.First(),
                    UserIds = g.Select(x => x.UserId).Distinct().ToList()
                })
            .Match(row => row.UserIds.Count >= minUsers)
            .ToListAsync(ct);
        return rows.ConvertAll(row => new SharedWatchlistTitle(ToDomain(row.Latest), row.UserIds));
    }

    private sealed class TitleKey
    {
        public int TmdbId { get; set; }
        public string MediaType { get; set; } = string.Empty;
    }

    private sealed class SharedTitleRow
    {
        public WatchlistItemDocument Latest { get; set; } = new();
        public List<string> UserIds { get; set; } = [];
    }

    private static WatchlistItem ToDomain(WatchlistItemDocument d) => new()
    {
        Id = d.Id,
        UserId = d.UserId,
        TmdbId = d.TmdbId,
        MediaType = MovieMapper.ParseMediaType(d.MediaType),
        Title = d.Title,
        Year = d.Year,
        PosterPath = d.PosterPath,
        VoteAverage = d.VoteAverage,
        RuntimeMinutes = d.RuntimeMinutes,
        LetterboxdSlug = d.LetterboxdSlug,
        GenreIds = d.GenreIds is { Count: > 0 } ? d.GenreIds.ToList() : [],
        CreatedAt = new DateTimeOffset(d.CreatedAt, TimeSpan.Zero)
    };
}
