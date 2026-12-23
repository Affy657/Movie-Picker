using Microsoft.Extensions.Logging;
using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure.Migrations;

public sealed class SealAccountEmailsMigration : IRepeatableDataMigration
{
    private const int BatchSize = 200;
    private const string IdElement = "_id";
    private const string IdentitiesElement = UserDocument.IdentitiesElement;

    private readonly IMongoCollection<BsonDocument> _users;
    private readonly IMongoCollection<AccountKeyDocument> _accountKeys;
    private readonly UserEmailSealing _sealing;
    private readonly PersonalDataKeyring _keyring;
    private readonly ILogger<SealAccountEmailsMigration> _logger;

    public SealAccountEmailsMigration(
        MongoCollectionFactory collections,
        UserEmailSealing sealing,
        PersonalDataKeyring keyring,
        ILogger<SealAccountEmailsMigration> logger)
    {
        _users = collections.GetCollectionOutsideTransactions<BsonDocument>("users");
        _accountKeys = collections.GetCollectionOutsideTransactions<AccountKeyDocument>(AccountKeyDocument.CollectionName);
        _sealing = sealing;
        _keyring = keyring;
        _logger = logger;
    }

    public string Id => "2026-12-23-001-seal-account-emails";

    public async Task<long> ExecuteAsync(CancellationToken ct = default)
    {
        if (await _keyring.OpenAsync(ct) is not { } keys)
            return 0;

        var outcome = await BackfillSteps.RunBatchesAsync(
            (limit, token) => ListAwaitingAsync(keys, limit, token),
            account => account[IdElement].AsObjectId.ToString(),
            SealAsync,
            (account, ex) => _logger.LogWarning(ex, "Addresses of account {AccountId} not sealed", account[IdElement]),
            BatchSize,
            ct);
        return outcome.Completed(Id);
    }

    private async Task<IReadOnlyList<BsonDocument>> ListAwaitingAsync(PersonalDataKeys keys, int limit, CancellationToken ct)
    {
        var holdsAnAddress = new BsonDocument("$or", new BsonArray
        {
            new BsonDocument(UserDocument.EmailElement, new BsonDocument("$gt", string.Empty)),
            new BsonDocument(UserDocument.PendingEmailElement, new BsonDocument("$gt", string.Empty)),
            new BsonDocument($"{IdentitiesElement}.{UserDocument.EmailElement}", new BsonDocument("$gt", string.Empty))
        });
        var addressesOnly = new BsonDocument
        {
            { UserDocument.EmailElement, 1 },
            { UserDocument.EmailFingerprintElement, 1 },
            { UserDocument.EmailSealedElement, 1 },
            { UserDocument.PendingEmailElement, 1 },
            { UserDocument.PendingEmailSealedElement, 1 },
            { IdentitiesElement, 1 }
        };
        var accounts = await _users.Find(holdsAnAddress).Project<BsonDocument>(addressesOnly).ToListAsync(ct);
        var keyIds = await _accountKeys.Find(FilterDefinition<AccountKeyDocument>.Empty).Project(key => key.Id).ToListAsync(ct);
        var withKey = keyIds.ToHashSet(StringComparer.Ordinal);
        return accounts.Where(account => AwaitsSealing(ReadAddresses(account), keys, withKey)).Take(limit).ToList();
    }

    private static bool AwaitsSealing(UserDocument account, PersonalDataKeys keys, HashSet<string> withKey)
    {
        if (!withKey.Contains(account.Id))
            return true;
        if (!string.IsNullOrEmpty(account.Email)
            && (account.EmailSealed is null || account.EmailFingerprint != keys.FingerprintOf(account.Email)))
            return true;
        if (!string.IsNullOrEmpty(account.PendingEmail) && account.PendingEmailSealed is null)
            return true;
        return (account.Identities ?? []).Exists(identity => identity.Email.Length > 0 && identity.EmailSealed is null);
    }

    private async Task<bool> SealAsync(BsonDocument read, CancellationToken ct)
    {
        var account = ReadAddresses(read);
        await _sealing.SealAsync(account, ct);

        var unchanged = new BsonDocument
        {
            { IdElement, read[IdElement] },
            { UserDocument.EmailElement, read.GetValue(UserDocument.EmailElement, BsonNull.Value) },
            { UserDocument.PendingEmailElement, read.GetValue(UserDocument.PendingEmailElement, BsonNull.Value) },
            { IdentitiesElement, read.GetValue(IdentitiesElement, BsonNull.Value) }
        };
        var result = await _users.UpdateOneAsync(unchanged, new BsonDocument("$set", SealedFieldsOf(account)), cancellationToken: ct);
        if (result.MatchedCount > 0)
            return true;

        if (!await _users.Find(new BsonDocument(IdElement, read[IdElement])).AnyAsync(ct))
            await _sealing.ForgetKeyAsync(account.Id, ct);
        return false;
    }

    private static BsonDocument SealedFieldsOf(UserDocument account)
    {
        var fields = new BsonDocument();
        if (account.EmailSealed is { } sealedAddress)
        {
            fields[UserDocument.EmailSealedElement] = sealedAddress;
            fields[UserDocument.EmailFingerprintElement] = account.EmailFingerprint;
        }
        if (account.PendingEmailSealed is { } sealedPending)
            fields[UserDocument.PendingEmailSealedElement] = sealedPending;
        foreach (var (position, identity) in (account.Identities ?? []).Index())
        {
            if (identity.EmailSealed is { } sealedIdentity)
                fields[$"{IdentitiesElement}.{position}.{UserDocument.EmailSealedElement}"] = sealedIdentity;
        }
        return fields;
    }

    private static UserDocument ReadAddresses(BsonDocument account) => BsonSerializer.Deserialize<UserDocument>(account);
}
