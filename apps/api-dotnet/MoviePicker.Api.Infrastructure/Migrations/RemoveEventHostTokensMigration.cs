using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;

namespace MoviePicker.Api.Infrastructure.Migrations;

public sealed class RemoveEventHostTokensMigration : IDataMigration
{
    private const string HostTokenElement = "hostToken";

    private readonly IMongoCollection<BsonDocument> _events;

    public RemoveEventHostTokensMigration(MongoCollectionFactory collections)
    {
        _events = collections.GetCollectionOutsideTransactions<BsonDocument>("events");
    }

    public string Id => "2026-12-26-001-remove-event-host-tokens";

    public async Task<long> ExecuteAsync(CancellationToken ct = default)
    {
        var result = await _events.UpdateManyAsync(
            Builders<BsonDocument>.Filter.Exists(HostTokenElement),
            Builders<BsonDocument>.Update.Unset(HostTokenElement),
            cancellationToken: ct);
        return result.ModifiedCount;
    }
}
