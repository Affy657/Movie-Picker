using Microsoft.Extensions.DependencyInjection;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public static class MongoRepositoryRegistration
{
    private const string AdapterPrefix = "Mongo";
    private const string RepositorySuffix = "Repository";

    public static IServiceCollection AddMongoRepositories(this IServiceCollection services)
    {
        foreach (var (port, adapter) in RepositoryAdapters())
        {
            services.AddScoped(port, adapter);
        }
        return services;
    }

    private static IEnumerable<(Type Port, Type Adapter)> RepositoryAdapters() =>
        typeof(MongoRepositoryRegistration).Assembly.GetTypes()
            .Where(type => type is { IsClass: true, IsAbstract: false, IsGenericTypeDefinition: false })
            .Where(type => type.Namespace == typeof(MongoRepositoryRegistration).Namespace)
            .Where(type => type.Name.StartsWith(AdapterPrefix, StringComparison.Ordinal)
                && type.Name.EndsWith(RepositorySuffix, StringComparison.Ordinal))
            .Select(adapter => (Port: PortOf(adapter), Adapter: adapter))
            .Where(pair => pair.Port is not null)
            .Select(pair => (pair.Port!, pair.Adapter));

    private static Type? PortOf(Type adapter)
    {
        var portName = "I" + adapter.Name[AdapterPrefix.Length..];
        return adapter.GetInterfaces().SingleOrDefault(port => port.Name == portName);
    }
}
