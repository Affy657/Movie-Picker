using System.Security.Cryptography;
using Microsoft.Extensions.Hosting;
using MongoDB.Driver;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class PersonalDataKeysGuard : IHostedService
{
    private readonly MongoCollectionFactory _collections;
    private readonly PersonalDataKeyring _keyring;

    public PersonalDataKeysGuard(MongoCollectionFactory collections, PersonalDataKeyring keyring)
    {
        _collections = collections;
        _keyring = keyring;
    }

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        var keys = await _keyring.OpenAsync(cancellationToken);
        var newest = await _collections
            .GetCollectionOutsideTransactions<AccountKeyDocument>(AccountKeyDocument.CollectionName)
            .Find(Builders<AccountKeyDocument>.Filter.Empty)
            .SortByDescending(key => key.Id)
            .FirstOrDefaultAsync(cancellationToken);
        if (newest is null)
            return;
        if (keys is null)
            throw new InvalidOperationException(
                $"The database holds account keys but {PersonalDataKeySettings.MasterKeyVariable} is not set: "
                + "starting would leave the sealed addresses out of date, then unreadable. Mount the secret again.");
        try
        {
            keys.OpenAccountKey(newest.Id, newest.WrappedKey);
        }
        catch (CryptographicException ex)
        {
            throw new InvalidOperationException(
                $"{PersonalDataKeySettings.MasterKeyVariable} does not open the account keys of this database: "
                + "it was replaced or belongs to another stage. Mount the version that sealed them.",
                ex);
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
