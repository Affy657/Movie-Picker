using Microsoft.Extensions.Hosting;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure;

public sealed class DataProtectionKeyRingGuard : IHostedService
{
    private readonly MongoCollectionFactory? _collections;
    private readonly DataProtectionKeyEncryptionKey _encryptionKey;

    public DataProtectionKeyRingGuard(MongoCollectionFactory? collections, DataProtectionKeyEncryptionKey encryptionKey)
    {
        _collections = collections;
        _encryptionKey = encryptionKey;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        if (_encryptionKey.IsConfigured || _collections is null)
            return Task.CompletedTask;
        if (new MongoXmlRepository(_collections).HasSealedElements())
            throw new InvalidOperationException(
                $"The Data Protection key ring is sealed but {DataProtectionKeyEncryptionKey.ConfigurationKey} is not set: "
                + "starting would sign every user out and leave the two-factor secrets unreadable. Mount the secret again.");
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
