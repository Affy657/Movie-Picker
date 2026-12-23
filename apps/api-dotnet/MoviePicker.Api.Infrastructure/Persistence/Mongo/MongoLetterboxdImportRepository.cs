using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoLetterboxdImportRepository : ILetterboxdImportRepository
{
    public const string CollectionName = "letterboxd_imports";

    private static readonly FilterDefinitionBuilder<LetterboxdImportDocument> Filter = Builders<LetterboxdImportDocument>.Filter;
    private static readonly UpdateDefinitionBuilder<LetterboxdImportDocument> Update = Builders<LetterboxdImportDocument>.Update;
    private static readonly ProjectionDefinition<LetterboxdImportDocument, LetterboxdImportDocument> WithoutFilms =
        Builders<LetterboxdImportDocument>.Projection.Exclude(x => x.Films);

    private static readonly FilterDefinition<LetterboxdImportDocument> Active =
        Filter.In(x => x.Status, [LetterboxdImportStatus.Running, LetterboxdImportStatus.Waiting]);

    private readonly TransactionalCollection<LetterboxdImportDocument> _collection;

    public MongoLetterboxdImportRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<LetterboxdImportDocument>(CollectionName);
    }

    public async Task<LetterboxdBackgroundImport?> AddAsync(LetterboxdBackgroundImport import, CancellationToken ct = default)
    {
        var added = import with { Id = ObjectId.GenerateNewId().ToString() };
        try
        {
            await _collection.InsertOneAsync(LetterboxdImportMapper.ToDocument(added), cancellationToken: ct);
            return added;
        }
        catch (MongoWriteException ex) when (ex.WriteError.Category == ServerErrorCategory.DuplicateKey)
        {
            return null;
        }
    }

    public async Task<IReadOnlyList<LetterboxdBackgroundImport>> ListProgressByUserIdAsync(string userId, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(userId, out _))
            return [];
        var documents = await _collection.Find(Filter.Eq(x => x.UserId, userId)).Project(WithoutFilms).ToListAsync(ct);
        return [.. documents.Select(LetterboxdImportMapper.ToImport)];
    }

    public async Task<LetterboxdBackgroundImport?> GetProgressAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return null;
        var document = await _collection.Find(Filter.Eq(x => x.Id, id)).Project(WithoutFilms).FirstOrDefaultAsync(ct);
        return document is null ? null : LetterboxdImportMapper.ToImport(document);
    }

    public async Task<LetterboxdBackgroundImport?> ClaimStepAsync(
        string id,
        int step,
        DateTimeOffset now,
        DateTimeOffset leaseUntil,
        CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return null;
        var free = Filter.Eq(x => x.LeaseUntil, null) | Filter.Lte(x => x.LeaseUntil, now.UtcDateTime);
        var claimed = await _collection.FindOneAndUpdateAsync(
            Filter.Eq(x => x.Id, id) & Filter.Eq(x => x.Step, step) & Active & free,
            Update.Set(x => x.LeaseUntil, leaseUntil.UtcDateTime).Set(x => x.UpdatedAt, now.UtcDateTime),
            new FindOneAndUpdateOptions<LetterboxdImportDocument> { ReturnDocument = ReturnDocument.After },
            ct);
        return claimed is null ? null : LetterboxdImportMapper.ToImport(claimed);
    }

    public Task<bool> SaveQueueAsync(LetterboxdBackgroundImport import, DateTimeOffset heldLease, CancellationToken ct = default) =>
        SaveAsync(import, heldLease, Progress(import).Set(x => x.Films, LetterboxdImportMapper.ToDocuments(import.Films)), ct);

    public Task<bool> SaveProgressAsync(LetterboxdBackgroundImport import, DateTimeOffset heldLease, CancellationToken ct = default) =>
        SaveAsync(import, heldLease, Progress(import), ct);

    public async Task RemovePendingChoicesAsync(
        string userId,
        LetterboxdImportKind kind,
        IReadOnlyCollection<int> rowIndexes,
        CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(userId, out _) || rowIndexes.Count == 0)
            return;
        await _collection.UpdateOneAsync(
            Filter.Eq(x => x.UserId, userId) & Filter.Eq(x => x.Kind, kind) & !Active,
            Update.PullFilter("lists.$[].pendingChoices", Builders<LetterboxdPendingChoiceDocument>.Filter.In(x => x.RowIndex, rowIndexes)),
            cancellationToken: ct);
    }

    public async Task<bool> RemoveAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return false;
        return (await _collection.DeleteOneAsync(Filter.Eq(x => x.Id, id), ct)).DeletedCount > 0;
    }

    public async Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(userId, out _))
            return 0;
        return (await _collection.DeleteManyAsync(Filter.Eq(x => x.UserId, userId), ct)).DeletedCount;
    }

    private async Task<bool> SaveAsync(
        LetterboxdBackgroundImport import,
        DateTimeOffset heldLease,
        UpdateDefinition<LetterboxdImportDocument> update,
        CancellationToken ct)
    {
        if (!ObjectId.TryParse(import.Id, out _))
            return false;
        var result = await _collection.UpdateOneAsync(
            Filter.Eq(x => x.Id, import.Id) & Filter.Eq(x => x.LeaseUntil, heldLease.UtcDateTime),
            update,
            cancellationToken: ct);
        return result.MatchedCount > 0;
    }

    private static UpdateDefinition<LetterboxdImportDocument> Progress(LetterboxdBackgroundImport import)
    {
        var document = LetterboxdImportMapper.ToDocument(import with { Films = [] });
        return Update
            .Set(x => x.Status, document.Status)
            .Set(x => x.Phase, document.Phase)
            .Set(x => x.Done, document.Done)
            .Set(x => x.Total, document.Total)
            .Set(x => x.Lists, document.Lists)
            .Set(x => x.Step, document.Step)
            .Set(x => x.Attempts, document.Attempts)
            .Set(x => x.LeaseUntil, document.LeaseUntil)
            .Set(x => x.NextAttemptAt, document.NextAttemptAt)
            .Set(x => x.Error, document.Error)
            .Set(x => x.UpdatedAt, document.UpdatedAt)
            .Set(x => x.FinishedAt, document.FinishedAt);
    }
}
