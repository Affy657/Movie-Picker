using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.BackgroundServices;
using MoviePicker.Api.Infrastructure.Caching;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure;

public static class InfrastructureServiceCollectionExtensions
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment,
        bool isTestContext)
    {
        services
            .AddOptions<MoviePickerOptions>()
            .Configure<IConfiguration>(MoviePickerOptionsBinding.Bind);

        services.AddMemoryCache();
        services.AddSingleton<TmdbEntryCache>();
        services.AddSingleton<CatalogEntryCache>();
        services.AddSingleton<SingleFlight>();
        services.AddSingleton(sp => new SharedCacheReadThrough(
            sp.GetRequiredService<CatalogEntryCache>(),
            sp.GetRequiredService<ISharedCache>(),
            sp.GetRequiredService<SingleFlight>()));

        services.AddMongoPersistence(configuration, environment, isTestContext);
        services.AddOutboundClients(configuration, environment);
        RegisterSecurity(services);
        services.AddSingleton(sp => PersonalDataKeySettings.From(
            sp.GetRequiredService<IConfiguration>(),
            sp.GetRequiredService<IHostEnvironment>()));
        services.AddSingleton<PersonalDataKeyring>();
        services.AddScoped<ISharedQuota, CounterSharedQuota>();

        var runsRemindersInProcess = environment.IsDevelopment()
            || MoviePickerOptionsBinding.IsInProcessRemindersEnabled(configuration);
        if (runsRemindersInProcess)
            services.AddHostedService<EventReminderService>();

        return services;
    }

    private static void RegisterSecurity(IServiceCollection services)
    {
        services.AddSingleton<IPasswordHasher, IdentityPasswordHasher>();
        services.AddSingleton<ISecretSealer, DataProtectionSecretSealer>();
        services.AddSingleton<IAdminDirectory, ConfiguredAdminDirectory>();
        services.AddSingleton<IPasskeyCeremony, Fido2PasskeyCeremony>();
        services.AddSingleton<IConfigurationManager<OpenIdConnectConfiguration>>(_ =>
            new ConfigurationManager<OpenIdConnectConfiguration>(
                GoogleOidcSchedulerTokenValidator.GoogleDiscoveryDocument,
                new OpenIdConnectConfigurationRetriever(),
                new HttpDocumentRetriever { RequireHttps = true }));
        services.AddSingleton<IGoogleOidcSchedulerTokenValidator, GoogleOidcSchedulerTokenValidator>();
        services.AddSingleton<ISchedulerCallerAuthenticator, SchedulerCallerAuthenticator>();
    }
}
