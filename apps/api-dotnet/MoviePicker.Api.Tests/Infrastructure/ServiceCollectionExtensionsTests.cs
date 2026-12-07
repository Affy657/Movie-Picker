using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure;
using MoviePicker.Api.Infrastructure.DoesTheDogDie;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Posters;
using MoviePicker.Api.Infrastructure.Tmdb;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure;

[Collection(ProcessEnvironmentCollection.Name)]
public sealed class ServiceCollectionExtensionsTests
{
    private sealed class FakeEnv : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private const string UnitTestMongoUri = "mongodb://localhost:27017/moviepicker_unit";

    private static ServiceCollection Wire(Dictionary<string, string?> config, string environment)
    {
        config.TryAdd("MONGODB_URI", UnitTestMongoUri);
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(config).Build();
        var services = new ServiceCollection();
        services.AddMoviePicker(configuration, new FakeEnv { EnvironmentName = environment });
        return services;
    }

    private static Type? ImplOf<TService>(IServiceCollection services) =>
        services.LastOrDefault(d => d.ServiceType == typeof(TService))?.ImplementationType;

    [Fact]
    public void AddMoviePicker_RegistersEveryHandlerInterfaceOfTheUseCasesNamespace()
    {
        var services = Wire([], Environments.Development);
        var handlerInterfaces = typeof(MoviePicker.Api.Infrastructure.ServiceCollectionExtensions).Assembly.GetTypes()
            .Where(t => t.IsInterface
                && t.Namespace is not null
                && t.Namespace.StartsWith("MoviePicker.Api.Application.UseCases", StringComparison.Ordinal)
                && t.Name.StartsWith('I')
                && t.Name.EndsWith("Handler", StringComparison.Ordinal))
            .ToList();

        var unregistered = handlerInterfaces
            .Where(i => services.All(d => d.ServiceType != i))
            .Select(i => i.Name)
            .ToList();

        Assert.NotEmpty(handlerInterfaces);
        Assert.Empty(unregistered);
    }

    [Fact]
    public void RegisterHandlers_RefusesAHandlerClassWithoutItsInterface()
    {
        var ex = Assert.Throws<InvalidOperationException>(() =>
            MoviePicker.Api.Infrastructure.ServiceCollectionExtensions.RegisterHandlerTypes(new ServiceCollection(), [typeof(OrphanHandler)]));

        Assert.Contains(nameof(OrphanHandler), ex.Message);
    }

    private sealed class OrphanHandler
    {
    }

    [Fact]
    public void AddMoviePicker_NoMongoUri_RefusesToStart()
    {
        var ex = Assert.Throws<InvalidOperationException>(() => Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "" },
            Environments.Development));

        Assert.Equal(MoviePicker.Api.Infrastructure.ServiceCollectionExtensions.MissingMongoUriMessage, ex.Message);
    }

    [Fact]
    public void AddMoviePicker_PosterCacheEnabled_RegistersMongoPosterStore()
    {
        var services = Wire([], Environments.Development);

        Assert.Equal(typeof(MongoPosterImageStore), ImplOf<IPosterImageStore>(services));
    }

    [Fact]
    public void AddMoviePicker_PosterCacheDisabled_RegistersDisabledPosterStore()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["POSTER_CACHE_ENABLED"] = "false" },
            Environments.Development);

        Assert.Equal(typeof(DisabledPosterImageStore), ImplOf<IPosterImageStore>(services));
    }

    [Fact]
    public void AddMoviePicker_E2eStubFlag_RegistersStubTmdbSearch()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["E2E_STUB_TMDB"] = "1" },
            Environments.Development);

        Assert.Equal(typeof(StubTmdbMovieSearch), ImplOf<ITmdbMovieSearch>(services));
    }

    [Fact]
    public void AddMoviePicker_E2eStubFlag_RegistersStubTriggerWarnings()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["E2E_STUB_TMDB"] = "1" },
            Environments.Development);

        Assert.Equal(typeof(StubTriggerWarningSource), ImplOf<ITriggerWarningSource>(services));
    }

    [Fact]
    public void AddMoviePicker_DevelopmentTargetingProdDatabase_Throws()
    {
        var ex = Assert.Throws<InvalidOperationException>(() => Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker" },
            Environments.Development));

        Assert.Contains("moviepicker", ex.Message);
    }

    [Fact]
    public void AddMoviePicker_ProductionWithProdDatabase_RegistersMongoRepositories()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker" },
            Environments.Production);

        Assert.Equal(typeof(MongoEventRepository), ImplOf<IEventRepository>(services));
        Assert.Equal(typeof(MongoUserRepository), ImplOf<IUserRepository>(services));
    }

    [Fact]
    public void AddMoviePicker_DevelopmentWithDedicatedDatabase_RegistersMongoRepositories()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker_dev" },
            Environments.Development);

        Assert.Equal(typeof(MongoEventRepository), ImplOf<IEventRepository>(services));
    }

    private const int CloudRunMaxInstances = 20;
    private const int AtlasClusterConnectionCap = 500;
    private const int ConnectionsReservedForOperatorsAndBackups = 100;

    [Fact]
    public void AddMoviePicker_MongoClientPool_FitsEveryCloudRunInstanceUnderTheClusterConnectionCap()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker" },
            Environments.Production);
        using var provider = services.BuildServiceProvider();

        var poolSize = provider.GetRequiredService<IMongoClient>().Settings.MaxConnectionPoolSize;

        Assert.True(
            poolSize * CloudRunMaxInstances <= AtlasClusterConnectionCap - ConnectionsReservedForOperatorsAndBackups,
            $"{poolSize} connections per instance times {CloudRunMaxInstances} instances exceeds the cluster budget");
    }

    [Fact]
    public void AddMoviePicker_MongoClientPool_OpensFourConnectionsAtOnceAndKeepsThemReady()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker" },
            Environments.Production);
        using var provider = services.BuildServiceProvider();

        var settings = provider.GetRequiredService<IMongoClient>().Settings;

        Assert.Equal(4, settings.MinConnectionPoolSize);
        Assert.Equal(4, settings.MaxConnecting);
    }

    [Fact]
    public void AddMoviePicker_MongoClientPool_KeepsTheWarmPoolWrittenInTheConnectionString()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker?minPoolSize=1&maxConnecting=3" },
            Environments.Production);
        using var provider = services.BuildServiceProvider();

        var settings = provider.GetRequiredService<IMongoClient>().Settings;

        Assert.Equal(1, settings.MinConnectionPoolSize);
        Assert.Equal(3, settings.MaxConnecting);
    }

    [Fact]
    public void AddMoviePicker_MongoClientPool_KeepsAPoolSizeWrittenInTheConnectionString()
    {
        var services = Wire(
            new Dictionary<string, string?> { ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker?maxPoolSize=7" },
            Environments.Production);
        using var provider = services.BuildServiceProvider();

        Assert.Equal(7, provider.GetRequiredService<IMongoClient>().Settings.MaxConnectionPoolSize);
    }
}
