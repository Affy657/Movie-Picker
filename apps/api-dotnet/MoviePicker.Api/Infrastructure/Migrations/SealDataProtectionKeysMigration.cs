using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure.Migrations;

public sealed class SealDataProtectionKeysMigration : IRepeatableDataMigration
{
    private readonly MongoCollectionFactory _collections;
    private readonly DataProtectionKeyEncryptionKey _encryptionKey;

    public SealDataProtectionKeysMigration(MongoCollectionFactory collections, DataProtectionKeyEncryptionKey encryptionKey)
    {
        _collections = collections;
        _encryptionKey = encryptionKey;
    }

    public string Id => "2026-12-14-001-seal-data-protection-keys";

    public Task<long> ExecuteAsync(CancellationToken ct = default)
    {
        var encryptor = _encryptionKey.CreateEncryptor();
        if (encryptor is null)
            return Task.FromResult(0L);

        var keyRing = new MongoXmlRepository(_collections);
        var sealedCount = 0L;
        foreach (var stored in keyRing.GetElementsAwaitingEncryption())
        {
            ct.ThrowIfCancellationRequested();
            var sealedKey = DataProtectionKeySealing.Seal(stored.Element, encryptor);
            if (sealedKey is null)
                continue;
            keyRing.StoreElement(sealedKey, stored.FriendlyName);
            sealedCount++;
        }
        return Task.FromResult(sealedCount);
    }
}
