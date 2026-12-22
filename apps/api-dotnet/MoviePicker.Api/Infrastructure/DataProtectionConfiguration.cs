using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.Extensions.Options;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure;

public static class DataProtectionConfiguration
{
    internal const string ApplicationName = "MoviePicker";

    public static void AddSharedDataProtection(this WebApplicationBuilder builder)
    {
        var encryptionKey = DataProtectionKeyEncryptionKey.From(builder.Configuration);
        builder.Services.AddSingleton(encryptionKey);
        var dataProtection = builder.Services
            .AddDataProtection()
            .SetApplicationName(ApplicationName);
        if (encryptionKey.CreateEncryptor() is { } encryptor)
            dataProtection.AddKeyManagementOptions(options => options.XmlEncryptor = encryptor);

        if (string.IsNullOrWhiteSpace(builder.Configuration["MONGODB_URI"]))
            return;

        builder.Services.AddScoped<IDataMigration, SealDataProtectionKeysMigration>();
        builder.Services.AddHostedService(sp =>
            new DataProtectionKeyRingGuard(sp.GetService<MongoCollectionFactory>(), encryptionKey));
        builder.Services.AddSingleton<IConfigureOptions<KeyManagementOptions>>(sp =>
        {
            var collections = sp.GetService<MongoCollectionFactory>();
            return new ConfigureOptions<KeyManagementOptions>(options =>
            {
                if (collections is not null)
                    options.XmlRepository = new MongoXmlRepository(collections);
            });
        });
    }
}
