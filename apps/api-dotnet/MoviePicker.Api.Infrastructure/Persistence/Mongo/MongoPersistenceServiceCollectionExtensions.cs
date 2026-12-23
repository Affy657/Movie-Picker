using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Migrations;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public static class MongoPersistenceServiceCollectionExtensions
{
    public const string MissingMongoUriMessage =
        "MONGODB_URI is not set: the API only runs on MongoDB. "
        + "On a workstation, start the local replica set with "
        + "`node scripts/mongo-replica-set.mjs --container movie-picker-mongo-test --port 27018` "
        + "(the container of `pnpm run test:api:mongo`), then set "
        + "MONGODB_URI=mongodb://127.0.0.1:27018/moviepicker_local?directConnection=true, "
        + "in the root .env or on the command line. See docs/development.md.";

    private const int DefaultMaxConnectionPoolSize = 20;
    private const int WarmConnections = 4;

    private static readonly string[] SharedDatabaseNames = ["moviepicker", "moviepicker_dev"];

    public static IServiceCollection AddMongoPersistence(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment,
        bool isTestContext)
    {
        var mongoUri = configuration["MONGODB_URI"];
        if (string.IsNullOrWhiteSpace(mongoUri))
            throw new InvalidOperationException(MissingMongoUriMessage);

        var mongoUrl = new MongoUrl(mongoUri);
        var databaseName = mongoUrl.DatabaseName ?? "moviepicker";
        if (isTestContext
            && SharedDatabaseNames.Contains(databaseName, StringComparer.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                $"Guard: a test suite targets the shared database '{databaseName}'. "
                + "The 'moviepicker' and 'moviepicker_dev' databases are never reachable from tests. "
                + "Provide a disposable database through MONGODB_TEST_URI or E2E_MONGODB_URI.");
        }
        if (environment.IsDevelopment()
            && string.Equals(databaseName, "moviepicker", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "Guard: in Development, MONGODB_URI targets the production database 'moviepicker'. "
                + "Use a dedicated, disposable database (e.g. 'moviepicker_dev'). "
                + "The 'moviepicker' database is only allowed in Production.");
        }
        services.AddSingleton<IMongoClient>(_ => new MongoClient(BuildMongoClientSettings(mongoUrl)));
        services.AddSingleton<MongoSessionAccessor>();
        services.AddSingleton<MongoCollectionFactory>();
        services.AddScoped<IUnitOfWork, MongoUnitOfWork>();
        services.AddSingleton<IMongoDatabase>(sp =>
        {
            var client = sp.GetRequiredService<IMongoClient>();
            return client.GetDatabase(databaseName);
        });
        services.AddSingleton<UserEmailSealing>();
        services.AddHostedService<PersonalDataKeysGuard>();
        services.AddMongoRepositories();
        services.AddScoped<IAuthSessionInvalidator, MongoAuthSessionInvalidator>();
        services.AddScoped<IAuthSessionDirectory, MongoAuthSessionDirectory>();
        services.AddScoped<IRateLimitCounterStore, MongoRateLimitCounterStore>();
        services.AddSingleton<MongoDatabaseHealthProbe>();
        services.AddSingleton<IDatabaseHealthProbe>(sp => new CachedDatabaseHealthProbe(
            sp.GetRequiredService<MongoDatabaseHealthProbe>(),
            sp.GetRequiredService<TimeProvider>()));
        services.AddSingleton<ISharedCache, MongoSharedCache>();
        services.AddHostedService<MongoIndexInitializer>();
        services.AddOptions<StoreChangeFeedOptions>();
        services.AddSingleton<MongoStoreChangeFeed>();
        services.AddSingleton<IStoreChangeFeed>(sp => sp.GetRequiredService<MongoStoreChangeFeed>());
        services.AddHostedService(sp => sp.GetRequiredService<MongoStoreChangeFeed>());
        return services.AddDataMigrations();
    }

    private static MongoClientSettings BuildMongoClientSettings(MongoUrl url)
    {
        var settings = MongoClientSettings.FromUrl(url);
        if (!ConnectionStringSets(url, "maxPoolSize"))
            settings.MaxConnectionPoolSize = DefaultMaxConnectionPoolSize;
        if (!ConnectionStringSets(url, "minPoolSize"))
            settings.MinConnectionPoolSize = WarmConnections;
        if (!ConnectionStringSets(url, "maxConnecting"))
            settings.MaxConnecting = WarmConnections;
        settings.ServerSelectionTimeout = TimeSpan.FromSeconds(10);
        return settings;
    }

    private static bool ConnectionStringSets(MongoUrl url, string option) =>
        url.Url.Contains(option + "=", StringComparison.OrdinalIgnoreCase);
}
