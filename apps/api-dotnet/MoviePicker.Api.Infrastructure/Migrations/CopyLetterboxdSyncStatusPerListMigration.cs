using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;

namespace MoviePicker.Api.Infrastructure.Migrations;

public sealed class CopyLetterboxdSyncStatusPerListMigration : IDataMigration
{
    private const string LastSyncAtElement = "letterboxdLastSyncAt";
    private const string LastSyncErrorElement = "letterboxdLastSyncError";
    private const string VersionElement = "version";

    private readonly IMongoCollection<BsonDocument> _users;

    public CopyLetterboxdSyncStatusPerListMigration(MongoCollectionFactory collections)
    {
        _users = collections.GetCollectionOutsideTransactions<BsonDocument>("users");
    }

    public string Id => "2026-12-26-002-copy-letterboxd-sync-status-per-list";

    public async Task<long> ExecuteAsync(CancellationToken ct = default)
    {
        var watchlistSwitchedOn = Builders<BsonDocument>.Filter.Ne("letterboxdSyncWatchlist", false);
        var watchedSwitchedOn = Builders<BsonDocument>.Filter.Eq("letterboxdSyncWatched", true);
        return await CopyAsync(LetterboxdImportTarget.Watchlist, LetterboxdImportTarget.Watched, watchlistSwitchedOn, ct)
            + await CopyAsync(LetterboxdImportTarget.Watched, LetterboxdImportTarget.Watchlist, watchedSwitchedOn, ct);
    }

    private async Task<long> CopyAsync(
        LetterboxdImportTarget list,
        LetterboxdImportTarget otherList,
        FilterDefinition<BsonDocument> switchedOn,
        CancellationToken ct)
    {
        var element = $"{UserDocument.LetterboxdListSyncsElement}.{UserDocumentMapper.ListSyncKey(list)}";
        var awaiting = Builders<BsonDocument>.Filter.And(
            Builders<BsonDocument>.Filter.Type(LastSyncAtElement, BsonType.DateTime),
            Builders<BsonDocument>.Filter.Exists(element, false),
            switchedOn);
        var concernsTheOtherList = new BsonDocument("$eq", new BsonArray
        {
            $"${LastSyncErrorElement}",
            LetterboxdListStatus.UnreadError(otherList)
        });
        var copy = new BsonDocument("$set", new BsonDocument
        {
            {
                element,
                new BsonDocument
                {
                    { "at", $"${LastSyncAtElement}" },
                    { "error", new BsonDocument("$cond", new BsonArray { concernsTheOtherList, "$$REMOVE", $"${LastSyncErrorElement}" }) }
                }
            },
            { VersionElement, new BsonDocument("$add", new BsonArray { new BsonDocument("$ifNull", new BsonArray { $"${VersionElement}", 0 }), 1 }) }
        });
        var result = await _users.UpdateManyAsync(
            awaiting,
            Builders<BsonDocument>.Update.Pipeline(new BsonDocumentStagePipelineDefinition<BsonDocument, BsonDocument>([copy])),
            cancellationToken: ct);
        return result.ModifiedCount;
    }
}
