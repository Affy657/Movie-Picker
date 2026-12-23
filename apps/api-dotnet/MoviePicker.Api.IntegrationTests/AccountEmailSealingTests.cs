using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AccountEmailSealingTests : IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private const string LinkedAddress = "linked@example.test";

    private readonly IServiceScope _scope;
    private readonly IUserRepository _users;
    private readonly MongoCollectionFactory _collections;
    private readonly IMongoCollection<BsonDocument> _rawUsers;
    private readonly IMongoCollection<AccountKeyDocument> _accountKeys;

    public AccountEmailSealingTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        _users = _scope.ServiceProvider.GetRequiredService<IUserRepository>();
        _collections = _scope.ServiceProvider.GetRequiredService<MongoCollectionFactory>();
        _rawUsers = _collections.GetCollectionOutsideTransactions<BsonDocument>("users");
        _accountKeys = _collections.GetCollectionOutsideTransactions<AccountKeyDocument>(AccountKeyDocument.CollectionName);
    }

    public void Dispose() => _scope.Dispose();

    private static string NewAddress() => $"member-{Guid.NewGuid():N}@example.test";

    private static User NewAccount(string email) => new()
    {
        Id = string.Empty,
        Email = email,
        PasswordHash = "hash",
        DisplayName = "Camille",
        Identities =
        [
            new LinkedIdentity
            {
                Provider = "google",
                Subject = Guid.NewGuid().ToString("N"),
                Email = LinkedAddress,
                LinkedAt = DateTimeOffset.UtcNow
            }
        ],
        CreatedAt = DateTimeOffset.UtcNow,
        UpdatedAt = DateTimeOffset.UtcNow
    };

    private static BsonDocument ById(string id) => new("_id", ObjectId.Parse(id));

    private Task<BsonDocument> RawAsync(string id) => _rawUsers.Find(ById(id)).SingleAsync();

    private Task<long> KeysOfAsync(string id) => _accountKeys.CountDocumentsAsync(key => key.Id == id);

    private Task<UpdateResult> EraseClearAddressesAsync(string id) => _rawUsers.UpdateOneAsync(ById(id), new BsonDocument
    {
        { "$unset", new BsonDocument("email", 1) },
        { "$set", new BsonDocument("identities.0.email", string.Empty) }
    });

    private Task<UpdateResult> EraseSealedAddressesAsync(string id) => _rawUsers.UpdateOneAsync(ById(id), new BsonDocument("$unset", new BsonDocument
    {
        { "emailSealed", 1 },
        { "emailFingerprint", 1 },
        { "identities.0.emailSealed", 1 }
    }));

    private SealAccountEmailsMigration Migration() =>
        Assert.Single(_scope.ServiceProvider.GetServices<IDataMigration>().OfType<SealAccountEmailsMigration>());

    private static PersonalDataKeyring Keyring(byte[]? masterKey)
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                [PersonalDataKeySettings.MasterKeyVariable] = masterKey is null ? null : Convert.ToBase64String(masterKey)
            })
            .Build();
        var environment = new HostingEnvironmentStub();
        return new PersonalDataKeyring(PersonalDataKeySettings.From(configuration, environment), new UnreachableKms());
    }

    private UserEmailSealing Sealing(PersonalDataKeyring keyring) =>
        new(_collections, keyring, TimeProvider.System, NullLogger<UserEmailSealing>.Instance);

    [Fact]
    public async Task ASavedAccount_CarriesItsAddressesInClearAndSealed()
    {
        var address = NewAddress();

        var account = await _users.AddAsync(NewAccount(address));

        var raw = await RawAsync(account.Id);
        Assert.Equal(address, raw["email"].AsString);
        Assert.Equal(64, raw["emailFingerprint"].AsString.Length);
        Assert.True(raw["emailSealed"].IsBsonBinaryData);
        Assert.True(raw["identities"][0]["emailSealed"].IsBsonBinaryData);
        Assert.Equal(1, await KeysOfAsync(account.Id));
    }

    [Fact]
    public async Task WithoutItsClearAddresses_AnAccountIsStillFoundAndRead()
    {
        var address = NewAddress();
        var account = await _users.AddAsync(NewAccount(address));
        await EraseClearAddressesAsync(account.Id);

        var found = await _users.GetByEmailAsync(address.ToUpperInvariant());
        var listed = Assert.Single(await _users.ListByIdsAsync([account.Id]));

        Assert.Equal(account.Id, found!.Id);
        Assert.Equal(address, found.Email);
        Assert.Equal(LinkedAddress, Assert.Single(found.Identities).Email);
        Assert.Equal(address, listed.Email);
    }

    [Fact]
    public async Task WithoutItsClearAddress_AnAddressIsStillTaken_AndTheRefusedAccountLeavesNoKey()
    {
        var address = NewAddress();
        var account = await _users.AddAsync(NewAccount(address));
        await EraseClearAddressesAsync(account.Id);
        var refusedId = ObjectId.GenerateNewId().ToString();

        var refused = await Assert.ThrowsAsync<ConflictException>(() => _users.AddAsync(NewAccount(address) with { Id = refusedId }));

        Assert.Equal(ErrorCodes.EmailTaken, refused.Reason);
        Assert.Equal(0, await KeysOfAsync(refusedId));
    }

    [Fact]
    public async Task WithoutItsClearAddress_TheConsoleStillFindsAndShowsTheAccount()
    {
        var address = NewAddress();
        var account = await _users.AddAsync(NewAccount(address));
        await EraseClearAddressesAsync(account.Id);
        var accounts = _scope.ServiceProvider.GetRequiredService<IAdminAccountRepository>();

        var page = await accounts.ListAsync(new AdminAccountQuery(
            AdminAccountKind.All, null, AdminAccountSearch.Parse(address), AdminAccountSort.Newest, null, 10));

        var row = Assert.Single(page.Items);
        Assert.Equal(account.Id, row.Id);
        Assert.Equal(address, row.Email);
    }

    [Fact]
    public async Task AChangedAddress_IsSealedAgainUnderTheSameKey()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        var before = await RawAsync(account.Id);
        var changed = NewAddress();

        await _users.UpdateAsync(account with { Email = changed });

        await EraseClearAddressesAsync(account.Id);
        Assert.NotEqual(before["emailFingerprint"], (await RawAsync(account.Id))["emailFingerprint"]);
        Assert.Equal(changed, (await _users.GetByIdAsync(account.Id))!.Email);
        Assert.Equal(1, await KeysOfAsync(account.Id));
    }

    [Fact]
    public async Task AnAddressAwaitingConfirmation_IsSealedToo_AndReadWithoutItsClearCopy()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        var awaited = NewAddress();

        await _users.UpdateAsync(account with { PendingEmail = awaited });

        var raw = await RawAsync(account.Id);
        Assert.Equal(awaited, raw["pendingEmail"].AsString);
        Assert.True(raw["pendingEmailSealed"].IsBsonBinaryData);
        await _rawUsers.UpdateOneAsync(ById(account.Id), new BsonDocument("$unset", new BsonDocument("pendingEmail", 1)));
        Assert.Equal(awaited, (await _users.GetByIdAsync(account.Id))!.PendingEmail);
    }

    [Fact]
    public async Task AnAddressNoLongerAwaited_LeavesNoSealedCopy()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        var waiting = await _users.UpdateAsync(account with { PendingEmail = NewAddress() });

        await _users.UpdateAsync(waiting with { PendingEmail = null });

        Assert.False((await RawAsync(account.Id)).Contains("pendingEmailSealed"));
        Assert.Null((await _users.GetByIdAsync(account.Id))!.PendingEmail);
    }

    [Fact]
    public async Task ADeletedAccount_TakesItsKeyAway_AndACopyOfItNoLongerOpens()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        await EraseClearAddressesAsync(account.Id);
        var copy = await RawAsync(account.Id);

        await _users.DeleteAsync(account.Id);
        await _rawUsers.InsertOneAsync(copy);

        Assert.Equal(0, await KeysOfAsync(account.Id));
        Assert.Equal(string.Empty, (await _users.GetByIdAsync(account.Id))!.Email);
    }

    [Fact]
    public async Task ADeletionThatIsRolledBack_KeepsTheKey()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        var unitOfWork = _scope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        await Assert.ThrowsAsync<InvalidOperationException>(() => unitOfWork.ExecuteAsync(async token =>
        {
            await _users.DeleteAsync(account.Id, token);
            throw new InvalidOperationException("failure after the deletion");
        }));

        Assert.Equal(1, await KeysOfAsync(account.Id));
    }

    [Fact]
    public async Task ACreationThatIsRolledBack_LeavesNoKey()
    {
        var id = ObjectId.GenerateNewId().ToString();
        var unitOfWork = _scope.ServiceProvider.GetRequiredService<IUnitOfWork>();

        await Assert.ThrowsAsync<InvalidOperationException>(() => unitOfWork.ExecuteAsync(async token =>
        {
            await _users.AddAsync(NewAccount(NewAddress()) with { Id = id }, token);
            throw new InvalidOperationException("failure after the creation");
        }));

        Assert.Equal(0, await KeysOfAsync(id));
    }

    [Fact]
    public async Task AWriteToADeletedAccount_GivesItNoNewKey()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        await _users.DeleteAsync(account.Id);

        await Assert.ThrowsAsync<NotFoundException>(() => _users.UpdateAsync(account));

        Assert.Equal(0, await KeysOfAsync(account.Id));
    }

    [Fact]
    public async Task AGuest_HasNoAddressAndNoKey()
    {
        var guest = await _users.AddAsync(NewAccount(string.Empty) with
        {
            Identities = [],
            GuestExpiresAt = DateTimeOffset.UtcNow.AddDays(1)
        });

        Assert.Equal(0, await KeysOfAsync(guest.Id));
    }

    [Fact]
    public async Task TheMigration_CompletesAnAccountThePreviousRevisionWrote_ThenLeavesItAlone()
    {
        var address = NewAddress();
        var account = await _users.AddAsync(NewAccount(address));
        await EraseSealedAddressesAsync(account.Id);
        await _accountKeys.DeleteOneAsync(key => key.Id == account.Id);

        await Migration().ExecuteAsync();
        var completed = await RawAsync(account.Id);
        await Migration().ExecuteAsync();

        Assert.Equal(completed, await RawAsync(account.Id));
        await EraseClearAddressesAsync(account.Id);
        var read = await _users.GetByEmailAsync(address);
        Assert.Equal(address, read!.Email);
        Assert.Equal(LinkedAddress, Assert.Single(read.Identities).Email);
    }

    [Fact]
    public async Task TheMigration_SealsAnAddressAwaitingConfirmation()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        var awaited = NewAddress();
        await _rawUsers.UpdateOneAsync(ById(account.Id), new BsonDocument("$set", new BsonDocument("pendingEmail", awaited)));

        await Migration().ExecuteAsync();

        await _rawUsers.UpdateOneAsync(ById(account.Id), new BsonDocument("$unset", new BsonDocument("pendingEmail", 1)));
        Assert.Equal(awaited, (await _users.GetByIdAsync(account.Id))!.PendingEmail);
    }

    [Fact]
    public async Task TheMigration_FollowsAnAddressThePreviousRevisionChanged()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        var changed = NewAddress();
        await _rawUsers.UpdateOneAsync(ById(account.Id), new BsonDocument("$set", new BsonDocument("email", changed)));

        await Migration().ExecuteAsync();

        await EraseClearAddressesAsync(account.Id);
        Assert.Equal(changed, (await _users.GetByEmailAsync(changed))!.Email);
    }

    [Fact]
    public async Task WithoutAMasterKey_AddressesStayAsTheyWere()
    {
        var address = NewAddress();
        var users = new MongoUserRepository(_collections, Sealing(Keyring(null)));

        var account = await users.AddAsync(NewAccount(address));

        Assert.False((await RawAsync(account.Id)).Contains("emailSealed"));
        Assert.Equal(0, await KeysOfAsync(account.Id));
        Assert.Equal(account.Id, (await users.GetByEmailAsync(address))!.Id);
        await users.DeleteAsync(account.Id);
    }

    [Fact]
    public async Task WithoutAMasterKey_ASealedAddressIsRefusedRatherThanReadAsEmpty()
    {
        var account = await _users.AddAsync(NewAccount(NewAddress()));
        await EraseClearAddressesAsync(account.Id);
        var users = new MongoUserRepository(_collections, Sealing(Keyring(null)));

        await Assert.ThrowsAsync<InvalidOperationException>(() => users.GetByIdAsync(account.Id));
    }

    [Fact]
    public async Task TheApi_RefusesToStartWithoutTheMasterKeyOfItsAccountKeys()
    {
        await _users.AddAsync(NewAccount(NewAddress()));

        var missing = await Assert.ThrowsAsync<InvalidOperationException>(
            () => new PersonalDataKeysGuard(_collections, Keyring(null)).StartAsync(CancellationToken.None));
        var replaced = await Assert.ThrowsAsync<InvalidOperationException>(
            () => new PersonalDataKeysGuard(_collections, Keyring(RandomNumberGenerator.GetBytes(32))).StartAsync(CancellationToken.None));

        Assert.Contains("is not set", missing.Message);
        Assert.Contains("does not open", replaced.Message);
        var keyring = _scope.ServiceProvider.GetRequiredService<PersonalDataKeyring>();
        await new PersonalDataKeysGuard(_collections, keyring).StartAsync(CancellationToken.None);
    }

    private sealed class HostingEnvironmentStub : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } =
            new Microsoft.Extensions.FileProviders.NullFileProvider();
    }

    private sealed class UnreachableKms : IMasterKeyDecrypter
    {
        public Task<byte[]> DecryptAsync(string keyName, byte[] ciphertext, CancellationToken ct = default) =>
            throw new HttpRequestException("Cloud KMS is never called with a clear master key.");
    }
}
