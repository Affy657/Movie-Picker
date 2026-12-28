using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class CopyLetterboxdSyncStatusPerListMigrationTests : IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private static readonly DateTimeOffset SharedAt = new(2026, 11, 20, 8, 30, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset OwnAt = new(2026, 12, 20, 8, 30, 0, TimeSpan.Zero);

    private readonly IServiceScope _scope;
    private readonly IUserRepository _users;
    private readonly IMongoCollection<BsonDocument> _rawUsers;

    public CopyLetterboxdSyncStatusPerListMigrationTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        _users = _scope.ServiceProvider.GetRequiredService<IUserRepository>();
        _rawUsers = _scope.ServiceProvider.GetRequiredService<MongoCollectionFactory>()
            .GetCollectionOutsideTransactions<BsonDocument>("users");
    }

    public void Dispose() => _scope.Dispose();

    private CopyLetterboxdSyncStatusPerListMigration Migration() =>
        Assert.Single(_scope.ServiceProvider.GetServices<IDataMigration>().OfType<CopyLetterboxdSyncStatusPerListMigration>());

    private async Task<User> AccountAsync(
        DateTimeOffset? sharedAt,
        string? sharedError = null,
        bool syncWatchlist = true,
        bool syncWatched = true,
        Dictionary<LetterboxdImportTarget, LetterboxdListSync>? ownSyncs = null)
    {
        var account = await _users.AddAsync(new User
        {
            Id = string.Empty,
            Email = $"member-{Guid.NewGuid():N}@example.test",
            PasswordHash = "hash",
            DisplayName = "Camille",
            LetterboxdUsername = "camille",
            LetterboxdSyncWatchlist = syncWatchlist,
            LetterboxdSyncWatched = syncWatched,
            LetterboxdListSyncs = ownSyncs ?? [],
            CreatedAt = OwnAt,
            UpdatedAt = OwnAt
        });
        if (sharedAt is { } at)
        {
            await _rawUsers.UpdateOneAsync(ById(account.Id), new BsonDocument("$set", new BsonDocument
            {
                { "letterboxdLastSyncAt", at.UtcDateTime },
                { "letterboxdLastSyncError", sharedError is null ? BsonNull.Value : sharedError }
            }));
        }
        return account;
    }

    private static BsonDocument ById(string id) => new("_id", ObjectId.Parse(id));

    private async Task<User> MigratedAsync(User account)
    {
        await Migration().ExecuteAsync();
        return (await _users.GetByIdAsync(account.Id))!;
    }

    [Fact]
    public async Task ExecuteAsync_AccountNeverSyncedSinceTheSharedStatus_GetsItsDateOnBothLists()
    {
        var account = await AccountAsync(SharedAt);

        var migrated = await MigratedAsync(account);

        Assert.Equal(new LetterboxdListSync(SharedAt, null), migrated.LetterboxdListSyncs[LetterboxdImportTarget.Watchlist]);
        Assert.Equal(new LetterboxdListSync(SharedAt, null), migrated.LetterboxdListSyncs[LetterboxdImportTarget.Watched]);
        Assert.True(migrated.Version > account.Version);
        Assert.Equal(0, await Migration().ExecuteAsync());
    }

    [Theory]
    [InlineData(ErrorCodes.LetterboxdWatchlistIncomplete, ErrorCodes.LetterboxdWatchlistIncomplete, null)]
    [InlineData(ErrorCodes.LetterboxdWatchedIncomplete, null, ErrorCodes.LetterboxdWatchedIncomplete)]
    [InlineData(ErrorCodes.LetterboxdSyncUnavailable, ErrorCodes.LetterboxdSyncUnavailable, ErrorCodes.LetterboxdSyncUnavailable)]
    public async Task ExecuteAsync_SharedError_GoesToTheListsItConcerns(string sharedError, string? watchlistError, string? watchedError)
    {
        var migrated = await MigratedAsync(await AccountAsync(SharedAt, sharedError));

        Assert.Equal(new LetterboxdListSync(SharedAt, watchlistError), migrated.LetterboxdListSyncs[LetterboxdImportTarget.Watchlist]);
        Assert.Equal(new LetterboxdListSync(SharedAt, watchedError), migrated.LetterboxdListSyncs[LetterboxdImportTarget.Watched]);
    }

    [Fact]
    public async Task ExecuteAsync_ListThatHasItsOwnDate_KeepsIt()
    {
        var own = new LetterboxdListSync(OwnAt, ErrorCodes.LetterboxdWatchedIncomplete);

        var migrated = await MigratedAsync(await AccountAsync(SharedAt, ownSyncs: new() { [LetterboxdImportTarget.Watched] = own }));

        Assert.Equal(own, migrated.LetterboxdListSyncs[LetterboxdImportTarget.Watched]);
        Assert.Equal(new LetterboxdListSync(SharedAt, null), migrated.LetterboxdListSyncs[LetterboxdImportTarget.Watchlist]);
    }

    [Theory]
    [InlineData(true, false, LetterboxdImportTarget.Watchlist)]
    [InlineData(false, true, LetterboxdImportTarget.Watched)]
    public async Task ExecuteAsync_ListSwitchedOff_GetsNoDate(bool syncWatchlist, bool syncWatched, LetterboxdImportTarget dated)
    {
        var migrated = await MigratedAsync(await AccountAsync(SharedAt, syncWatchlist: syncWatchlist, syncWatched: syncWatched));

        Assert.Equal(dated, Assert.Single(migrated.LetterboxdListSyncs).Key);
    }

    [Fact]
    public async Task ExecuteAsync_AccountThatNeverSynced_IsLeftAlone()
    {
        var account = await AccountAsync(null);

        var migrated = await MigratedAsync(account);

        Assert.Empty(migrated.LetterboxdListSyncs);
        Assert.Equal(account.Version, migrated.Version);
    }
}
