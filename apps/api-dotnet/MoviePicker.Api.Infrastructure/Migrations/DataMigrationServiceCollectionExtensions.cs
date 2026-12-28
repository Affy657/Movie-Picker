using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Migrations;

public static class DataMigrationServiceCollectionExtensions
{
    public static IServiceCollection AddDataMigrations(this IServiceCollection services)
    {
        services.AddScoped<IDataMigration, AssignMissingUserHandlesMigration>();
        services.AddScoped<IDataMigration, BackfillMovieGenresMigration>();
        services.AddScoped<IDataMigration, BackfillWatchlistFactsMigration>();
        services.AddScoped<IDataMigration, BackfillEventStartAtMigration>();
        services.AddScoped<IDataMigration, BackfillEventRecapSlugMigration>();
        services.AddScoped<IDataMigration, RewriteLegacyPosterPathsMigration>();
        services.AddScoped<IDataMigration, ConfirmProviderVouchedAddressesMigration>();
        services.AddScoped<IDataMigration, SealAccountEmailsMigration>();
        services.AddScoped<IDataMigration, ConfirmGmailAddressesLinkedToGoogleMigration>();
        services.AddScoped<IDataMigration, AskMembersToConfirmTheirAddressMigration>();
        services.AddScoped<IDataMigration, RemoveEventHostTokensMigration>();
        services.AddScoped<IDataMigration, CopyLetterboxdSyncStatusPerListMigration>();
        services.AddHostedService<DataMigrationRunner>();
        return services;
    }
}
