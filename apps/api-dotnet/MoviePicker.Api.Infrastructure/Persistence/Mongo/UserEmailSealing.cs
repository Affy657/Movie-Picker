using Microsoft.Extensions.Logging;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class UserEmailSealing
{
    private const string AccountField = "email";
    private const string PendingField = "pendingEmail";

    private readonly TransactionalCollection<AccountKeyDocument> _accountKeys;
    private readonly IMongoCollection<AccountKeyDocument> _committedAccountKeys;
    private readonly PersonalDataKeyring _keyring;
    private readonly TimeProvider _clock;
    private readonly ILogger<UserEmailSealing> _logger;

    public UserEmailSealing(
        MongoCollectionFactory collections,
        PersonalDataKeyring keyring,
        TimeProvider clock,
        ILogger<UserEmailSealing> logger)
    {
        _accountKeys = collections.GetCollection<AccountKeyDocument>(AccountKeyDocument.CollectionName);
        _committedAccountKeys = collections.GetCollectionOutsideTransactions<AccountKeyDocument>(AccountKeyDocument.CollectionName);
        _keyring = keyring;
        _clock = clock;
        _logger = logger;
    }

    public async Task<BsonDocument> AddressFilterAsync(string normalizedEmail, CancellationToken ct = default)
    {
        var byClearAddress = new BsonDocument(UserDocument.EmailElement, normalizedEmail);
        if (await _keyring.OpenAsync(ct) is not { } keys)
            return byClearAddress;
        return new BsonDocument("$or", new BsonArray
        {
            byClearAddress,
            new BsonDocument
            {
                { UserDocument.EmailFingerprintElement, keys.FingerprintOf(normalizedEmail) },
                { UserDocument.EmailElement, BsonNull.Value }
            }
        });
    }

    public async Task SealAsync(UserDocument account, CancellationToken ct = default)
    {
        if (await _keyring.OpenAsync(ct) is not { } keys || !HoldsAnAddress(account))
            return;

        var cipher = keys.OpenAccountKey(account.Id, await GetOrCreateKeyAsync(account.Id, keys, ct));
        if (!string.IsNullOrEmpty(account.Email))
        {
            account.EmailFingerprint = keys.FingerprintOf(account.Email);
            account.EmailSealed = cipher.Seal(AccountField, account.Email);
        }
        if (!string.IsNullOrEmpty(account.PendingEmail))
            account.PendingEmailSealed = cipher.Seal(PendingField, account.PendingEmail);
        foreach (var identity in IdentitiesOf(account).Where(identity => identity.Email.Length > 0))
            identity.EmailSealed = cipher.Seal(FieldOf(identity), identity.Email);
    }

    public async Task OpenAsync(IReadOnlyCollection<UserDocument> accounts, CancellationToken ct = default)
    {
        var closed = accounts.Where(HoldsAClosedAddress).ToList();
        if (closed.Count == 0)
            return;

        var keys = await _keyring.OpenAsync(ct) ?? throw new InvalidOperationException(
            $"An account holds a sealed address but {PersonalDataKeySettings.MasterKeyVariable} is not set: mount the secret again.");
        var ids = closed.Select(account => account.Id).ToList();
        var stored = await _accountKeys.Find(key => ids.Contains(key.Id)).ToListAsync(ct);
        var wrappedKeys = stored.ToDictionary(key => key.Id, key => key.WrappedKey, StringComparer.Ordinal);
        foreach (var account in closed)
        {
            if (wrappedKeys.TryGetValue(account.Id, out var wrappedKey))
                Open(account, keys.OpenAccountKey(account.Id, wrappedKey));
            else
                _logger.LogError("Account {AccountId} holds a sealed address and has no key to open it", account.Id);
        }
    }

    public Task ForgetKeyAsync(string accountId, CancellationToken ct = default) =>
        _accountKeys.DeleteOneAsync(key => key.Id == accountId, ct);

    public Task DropKeyOfUnsavedAccountAsync(string accountId, CancellationToken ct = default) =>
        _committedAccountKeys.DeleteOneAsync(key => key.Id == accountId, ct);

    private async Task<byte[]> GetOrCreateKeyAsync(string accountId, PersonalDataKeys keys, CancellationToken ct)
    {
        var existing = await _accountKeys.Find(key => key.Id == accountId).FirstOrDefaultAsync(ct);
        if (existing is not null)
            return existing.WrappedKey;

        var stored = await _accountKeys.FindOneAndUpdateAsync(
            Builders<AccountKeyDocument>.Filter.Eq(key => key.Id, accountId),
            Builders<AccountKeyDocument>.Update
                .SetOnInsert(key => key.WrappedKey, keys.CreateAccountKey(accountId))
                .SetOnInsert(key => key.CreatedAt, _clock.GetUtcNow().UtcDateTime),
            new FindOneAndUpdateOptions<AccountKeyDocument> { IsUpsert = true, ReturnDocument = ReturnDocument.After },
            ct);
        return stored.WrappedKey;
    }

    private static void Open(UserDocument account, AccountCipher cipher)
    {
        if (string.IsNullOrEmpty(account.Email) && account.EmailSealed is { } sealedAddress)
            account.Email = cipher.Open(AccountField, sealedAddress);
        if (string.IsNullOrEmpty(account.PendingEmail) && account.PendingEmailSealed is { } sealedPending)
            account.PendingEmail = cipher.Open(PendingField, sealedPending);
        foreach (var identity in IdentitiesOf(account).Where(IsClosed))
            identity.Email = cipher.Open(FieldOf(identity), identity.EmailSealed!);
    }

    private static List<UserIdentityDocument> IdentitiesOf(UserDocument account) => account.Identities ?? [];

    private static bool HoldsAnAddress(UserDocument account) =>
        !string.IsNullOrEmpty(account.Email)
        || !string.IsNullOrEmpty(account.PendingEmail)
        || IdentitiesOf(account).Exists(identity => identity.Email.Length > 0);

    private static bool HoldsAClosedAddress(UserDocument account) =>
        (string.IsNullOrEmpty(account.Email) && account.EmailSealed is not null)
        || (string.IsNullOrEmpty(account.PendingEmail) && account.PendingEmailSealed is not null)
        || IdentitiesOf(account).Exists(IsClosed);

    private static bool IsClosed(UserIdentityDocument identity) => identity.Email.Length == 0 && identity.EmailSealed is not null;

    private static string FieldOf(UserIdentityDocument identity) => $"identities/{identity.Provider}/{identity.Subject}";
}
