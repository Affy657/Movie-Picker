using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Posters;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public static class InMemoryPersistenceServiceCollectionExtensions
{
    public static IServiceCollection ReplacePersistenceWithInMemoryDoubles(this IServiceCollection services)
    {
        Replace<IEventRepository, InMemoryEventRepository>(services);
        Replace<IParticipantRepository, InMemoryParticipantRepository>(services);
        Replace<IUserRepository, InMemoryUserRepository>(services);
        Replace<IPasswordResetTokenRepository, InMemoryPasswordResetTokenRepository>(services);
        Replace<IAssistantAuthorizationRepository, InMemoryAssistantAuthorizationRepository>(services);
        Replace<IAssistantConnectionRepository, InMemoryAssistantConnectionRepository>(services);
        Replace<IKnownDeviceRepository, InMemoryKnownDeviceRepository>(services);
        Replace<IEmailVerificationTokenRepository, InMemoryEmailVerificationTokenRepository>(services);
        Replace<IAvatarPhotoRepository, InMemoryAvatarPhotoRepository>(services);
        Replace<IBannerPhotoRepository, InMemoryBannerPhotoRepository>(services);
        Replace<IMovieRepository, InMemoryMovieRepository>(services);
        Replace<IVoteRepository, InMemoryVoteRepository>(services);
        Replace<ISeenMarkRepository, InMemorySeenMarkRepository>(services);
        Replace<IMovieReactionRepository, InMemoryMovieReactionRepository>(services);
        Replace<IMovieRatingRepository, InMemoryMovieRatingRepository>(services);
        Replace<IAuthSessionInvalidator, InMemoryAuthSessionInvalidator>(services);
        Replace<IAuthSessionDirectory, InMemoryAuthSessionDirectory>(services);
        Replace<IPushSubscriptionRepository, InMemoryPushSubscriptionRepository>(services);
        Replace<IFollowRepository, InMemoryFollowRepository>(services);
        Replace<IWatchlistRepository, InMemoryWatchlistRepository>(services);
        Replace<IStreamingTitleRepository, InMemoryStreamingTitleRepository>(services);
        Replace<IMovieListRepository, InMemoryMovieListRepository>(services);
        Replace<IFriendGroupRepository, InMemoryFriendGroupRepository>(services);
        Replace<IWatchedTitleRepository, InMemoryWatchedTitleRepository>(services);
        Replace<ISavedListRepository, InMemorySavedListRepository>(services);
        Replace<ILetterboxdTopRepository, InMemoryLetterboxdTopRepository>(services);
        Replace<IUserNotificationRepository, InMemoryUserNotificationRepository>(services);
        Replace<IKofiWebhookLogRepository, InMemoryKofiWebhookLogRepository>(services);
        Replace<IYearReviewSnapshotRepository, InMemoryYearReviewSnapshotRepository>(services);
        Replace<IUsageCountRepository, InMemoryUsageCountRepository>(services);
        Replace<INotificationDedupRepository, InMemoryNotificationDedupRepository>(services);
        Replace<INotificationOutboxRepository, InMemoryNotificationOutboxRepository>(services);
        Replace<ILetterboxdImportRepository, InMemoryLetterboxdImportRepository>(services);
        Replace<IRateLimitCounterStore, InMemoryRateLimitCounterStore>(services);
        Replace<IDatabaseHealthProbe, InMemoryDatabaseHealthProbe>(services);
        Replace<IMigrationHistoryRepository, InMemoryMigrationHistoryRepository>(services);
        Replace<IUnitOfWork, InMemoryUnitOfWork>(services);
        Replace<ISharedCache, InMemorySharedCache>(services);
        Replace<IEventPresenceRepository, InMemoryEventPresenceRepository>(services);
        Replace<IServiceStatusRepository, InMemoryServiceStatusRepository>(services);
        Replace<IAdminAuditRepository, InMemoryAdminAuditRepository>(services);
        Replace<IAdminUsageRepository, InMemoryAdminUsageRepository>(services);
        Replace<IAdminAccountRepository, InMemoryAdminAccountRepository>(services);
        Replace<IPhotoReportRepository, InMemoryPhotoReportRepository>(services);

        if (services.Any(d => d.ServiceType == typeof(IPosterImageStore) && d.ImplementationType == typeof(MongoPosterImageStore)))
            Replace<IPosterImageStore, MemoryPosterImageStore>(services);

        return services;
    }

    private static void Replace<TService, TImplementation>(IServiceCollection services)
        where TService : class
        where TImplementation : class, TService
    {
        services.RemoveAll<TService>();
        services.AddSingleton<TService, TImplementation>();
    }
}
