using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class RemoveEventHostTokensMigrationTests : IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private readonly IServiceScope _scope;
    private readonly IMongoCollection<BsonDocument> _events;

    public RemoveEventHostTokensMigrationTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        _events = _scope.ServiceProvider.GetRequiredService<MongoCollectionFactory>()
            .GetCollectionOutsideTransactions<BsonDocument>("events");
    }

    public void Dispose() => _scope.Dispose();

    private RemoveEventHostTokensMigration Migration() =>
        Assert.Single(_scope.ServiceProvider.GetServices<IDataMigration>().OfType<RemoveEventHostTokensMigration>());

    private async Task<BsonDocument> StoredAsync(BsonDocument night)
    {
        night.InsertAt(0, new BsonElement("_id", ObjectId.GenerateNewId()));
        night["slug"] = Guid.NewGuid().ToString("N");
        await _events.InsertOneAsync(night);
        return night;
    }

    private Task<BsonDocument> ReadAsync(BsonDocument night) =>
        _events.Find(new BsonDocument("_id", night["_id"])).SingleAsync();

    [Fact]
    public async Task ExecuteAsync_ErasesTheTokenOfTheOldNights_AndNothingElse()
    {
        var old = await StoredAsync(new BsonDocument { { "title", "Soirée d'avant" }, { "version", 3 }, { "hostToken", "secret" } });
        var emptied = await StoredAsync(new BsonDocument { { "title", "Jeton vide" }, { "hostToken", BsonNull.Value } });
        var recent = await StoredAsync(new BsonDocument { { "title", "Soirée récente" }, { "version", 1 } });

        var erased = await Migration().ExecuteAsync();

        Assert.Equal(2, erased);
        old.Remove("hostToken");
        emptied.Remove("hostToken");
        Assert.Equal(old, await ReadAsync(old));
        Assert.Equal(emptied, await ReadAsync(emptied));
        Assert.Equal(recent, await ReadAsync(recent));
        Assert.Equal(0, await Migration().ExecuteAsync());
    }
}
