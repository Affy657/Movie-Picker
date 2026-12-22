using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoPhotoReportRepository : IPhotoReportRepository
{
    public const string CollectionName = "photo_reports";

    private const string NewReporterField = "_newReporter";
    private const string ReporterIdsPath = "$" + PhotoReportDocument.ReportersElement + "." + PhotoReporterDocument.UserIdElement;
    private const string IfNull = "$ifNull";
    private const string Cond = "$cond";
    private const string Literal = "$literal";
    private const string Remove = "$$REMOVE";

    private readonly TransactionalCollection<PhotoReportDocument> _collection;

    public MongoPhotoReportRepository(MongoCollectionFactory collections)
    {
        _collection = collections.GetCollection<PhotoReportDocument>(CollectionName);
    }

    public async Task<PhotoReport> RecordAsync(PhotoReportSubmission submission, CancellationToken ct = default)
    {
        var recorded = await _collection.FindOneAndUpdateAsync(
            Builders<PhotoReportDocument>.Filter.Eq(d => d.PhotoKey, submission.PhotoKey),
            Builders<PhotoReportDocument>.Update.Pipeline(RecordingStages(submission)),
            new FindOneAndUpdateOptions<PhotoReportDocument> { IsUpsert = true, ReturnDocument = ReturnDocument.After },
            ct);
        return recorded.ToDomain();
    }

    public async Task<PhotoReport?> GetAsync(string id, CancellationToken ct = default)
    {
        if (!MongoObjectIds.IsValid(id))
            return null;
        var doc = await _collection.Find(d => d.Id == id).FirstOrDefaultAsync(ct);
        return doc?.ToDomain();
    }

    public async Task<IReadOnlyList<PhotoReport>> ListOpenAsync(PhotoReportCursor? after, int limit, CancellationToken ct = default)
    {
        var filters = Builders<PhotoReportDocument>.Filter;
        var open = filters.Eq(d => d.Status, PhotoReportDocument.OpenStatus);
        var filter = after is null
            ? open
            : open & (filters.Lt(d => d.LastReportedAt, after.LastReportedAt.UtcDateTime)
                | (filters.Eq(d => d.LastReportedAt, after.LastReportedAt.UtcDateTime) & filters.Lt(d => d.Id, after.Id)));
        var docs = await _collection.Find(filter)
            .SortByDescending(d => d.LastReportedAt)
            .ThenByDescending(d => d.Id)
            .Limit(limit)
            .ToListAsync(ct);
        return docs.ConvertAll(doc => doc.ToDomain());
    }

    public async Task<bool> SaveDecisionAsync(PhotoReport decided, CancellationToken ct = default)
    {
        if (!MongoObjectIds.IsValid(decided.Id))
            return false;
        var result = await _collection.UpdateOneAsync(
            d => d.Id == decided.Id
                && d.Status == PhotoReportDocument.OpenStatus
                && d.ReportCount == decided.ReportCount
                && d.LastReportedAt == decided.LastReportedAt.UtcDateTime,
            Builders<PhotoReportDocument>.Update
                .Set(d => d.Status, PhotoReportDocument.StatusOf(decided.Status))
                .Set(d => d.DecidedAt, decided.DecidedAt?.UtcDateTime)
                .Set(d => d.Rule, decided.Rule is { } rule ? ModerationRules.CodeOf(rule) : null)
                .Set(d => d.NotifiedUserIds, decided.NotifiedUserIds.ToList()),
            cancellationToken: ct);
        return result.MatchedCount == 1;
    }

    public async Task MarkObsoleteAsync(IReadOnlyCollection<string> ids, DateTimeOffset at, CancellationToken ct = default)
    {
        var valid = ids.Where(MongoObjectIds.IsValid).ToList();
        if (valid.Count == 0)
            return;
        await _collection.UpdateManyAsync(
            Builders<PhotoReportDocument>.Filter.In(d => d.Id, valid)
                & Builders<PhotoReportDocument>.Filter.Eq(d => d.Status, PhotoReportDocument.OpenStatus),
            Builders<PhotoReportDocument>.Update
                .Set(d => d.Status, PhotoReportDocument.ObsoleteStatus)
                .Set(d => d.DecidedAt, at.UtcDateTime),
            cancellationToken: ct);
    }

    public async Task DeleteForAccountAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return;
        await _collection.DeleteManyAsync(d => d.OwnerUserId == userId, ct);
        await _collection.UpdateManyAsync(
            Builders<PhotoReportDocument>.Filter.ElemMatch(d => d.Reporters, reporter => reporter.UserId == userId),
            Builders<PhotoReportDocument>.Update
                .PullFilter(d => d.Reporters, reporter => reporter.UserId == userId)
                .Pull(d => d.NotifiedUserIds, userId)
                .Inc(d => d.ReportCount, -1),
            cancellationToken: ct);
        await _collection.DeleteManyAsync(d => d.Reporters.Count == 0, ct);
    }

    private static BsonDocument[] RecordingStages(PhotoReportSubmission submission)
    {
        var at = new BsonDateTime(submission.At.UtcDateTime);
        var isNewReporter = "$" + NewReporterField;
        var reopens = new BsonDocument("$and", new BsonArray
        {
            isNewReporter,
            new BsonDocument("$eq", new BsonArray { "$" + PhotoReportDocument.StatusElement, PhotoReportDocument.DismissedStatus })
        });
        var reporter = new BsonDocument
        {
            { PhotoReporterDocument.UserIdElement, new BsonDocument(Literal, submission.ReporterUserId) },
            { PhotoReportDocument.FirstReportedAtElement, at }
        };
        return
        [
            new BsonDocument("$set", new BsonDocument(NewReporterField, new BsonDocument("$not", new BsonArray
            {
                new BsonDocument("$in", new BsonArray
                {
                    new BsonDocument(Literal, submission.ReporterUserId),
                    new BsonDocument(IfNull, new BsonArray { ReporterIdsPath, new BsonArray() })
                })
            }))),
            new BsonDocument("$set", new BsonDocument
            {
                { PhotoReportDocument.OwnerUserIdElement, Existing(PhotoReportDocument.OwnerUserIdElement, new BsonDocument(Literal, submission.OwnerUserId)) },
                { PhotoReportDocument.KindElement, Existing(PhotoReportDocument.KindElement, ReportedPhotos.CodeOf(submission.Kind)) },
                {
                    PhotoReportDocument.ReportersElement, new BsonDocument(Cond, new BsonArray
                    {
                        isNewReporter,
                        new BsonDocument("$concatArrays", new BsonArray
                        {
                            Existing(PhotoReportDocument.ReportersElement, new BsonArray()),
                            new BsonArray { reporter }
                        }),
                        "$" + PhotoReportDocument.ReportersElement
                    })
                },
                {
                    PhotoReportDocument.ReportCountElement, new BsonDocument("$add", new BsonArray
                    {
                        Existing(PhotoReportDocument.ReportCountElement, 0),
                        new BsonDocument(Cond, new BsonArray { isNewReporter, 1, 0 })
                    })
                },
                { PhotoReportDocument.FirstReportedAtElement, Existing(PhotoReportDocument.FirstReportedAtElement, at) },
                { PhotoReportDocument.LastReportedAtElement, at },
                {
                    PhotoReportDocument.StatusElement, new BsonDocument(Cond, new BsonArray
                    {
                        reopens,
                        PhotoReportDocument.OpenStatus,
                        Existing(PhotoReportDocument.StatusElement, PhotoReportDocument.OpenStatus)
                    })
                },
                { PhotoReportDocument.DecidedAtElement, new BsonDocument(Cond, new BsonArray { reopens, Remove, "$" + PhotoReportDocument.DecidedAtElement }) },
                { PhotoReportDocument.RuleElement, new BsonDocument(Cond, new BsonArray { reopens, Remove, "$" + PhotoReportDocument.RuleElement }) },
                { PhotoReportDocument.NotifiedUserIdsElement, Existing(PhotoReportDocument.NotifiedUserIdsElement, new BsonArray()) }
            }),
            new BsonDocument("$unset", NewReporterField)
        ];
    }

    private static BsonDocument Existing(string field, BsonValue fallback) =>
        new(IfNull, new BsonArray { "$" + field, fallback });
}
