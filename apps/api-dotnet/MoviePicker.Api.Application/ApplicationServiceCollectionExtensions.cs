using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Avatars;
using MoviePicker.Api.Application.Banners;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.AnnounceWheelWinner;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;
using MoviePicker.Api.Application.UseCases.Auth.TwoFactor;
using MoviePicker.Api.Application.UseCases.AvatarFrames;
using MoviePicker.Api.Application.UseCases.EventLive;
using MoviePicker.Api.Application.UseCases.FinishedEvents;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Application.UseCases.GlobalSearch;
using MoviePicker.Api.Application.UseCases.GuestAccess;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Application.UseCases.LetterboxdTop;
using MoviePicker.Api.Application.UseCases.ListMyEvents;
using MoviePicker.Api.Application.UseCases.MovieLists;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.PublicLists;
using MoviePicker.Api.Application.UseCases.RecurringEvents;
using MoviePicker.Api.Application.UseCases.SavedLists;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Application.UseCases.ServiceStatus;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Application.UseCases.YearReviews;

namespace MoviePicker.Api.Application;

public static class ApplicationServiceCollectionExtensions
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        RegisterPasses(services);
        RegisterSharedServices(services);
        RegisterEventLive(services);
        RegisterHandlers(services);
        return services;
    }

    private static void RegisterPasses(IServiceCollection services)
    {
        services.AddScoped<IEventReminderPass, EventReminderPass>();
        services.AddScoped<IYearReviewAnnouncementPass, YearReviewAnnouncementPass>();
        services.AddScoped<IYearReviewFreezePass, YearReviewFreezePass>();
        services.AddScoped<IStreamingArrivalPass, StreamingArrivalPass>();
        services.AddScoped<IRatingReminderPass, RatingReminderPass>();
        services.AddScoped<INotificationOutboxPass, NotificationOutboxPass>();
        services.AddScoped<IRecurringEventPass, RecurringEventPass>();
        services.AddScoped<IFinishedEventWatchlistPass, FinishedEventWatchlistPass>();
        services.AddScoped<ICatalogWarmPass, CatalogWarmPass>();
        services.AddScoped<IServiceStatusProbePass, ServiceStatusProbePass>();
    }

    private static void RegisterEventLive(IServiceCollection services)
    {
        services.AddOptions<EventLiveOptions>();
        services.AddSingleton<IEventLiveFeed, EventLiveHub>();
    }

    private static void RegisterSharedServices(IServiceCollection services)
    {
        services.AddSingleton<LetterboxdTopRefreshGate>();
        services.AddScoped<ILetterboxdTopRefresher, LetterboxdTopRefresher>();
        services.AddScoped<LetterboxdWatchlistSynchronizer>();
        services.AddScoped<LetterboxdWatchlistWriter>();
        services.AddScoped<LetterboxdSyncJournal>();
        services.AddScoped<LetterboxdSyncAdmission>();
        services.AddScoped<LetterboxdProfileReader>();
        services.AddScoped<LetterboxdImportBatch>();
        services.AddScoped<LetterboxdDepartures>();
        services.AddScoped<LetterboxdImportStarter>();
        services.AddScoped<ILetterboxdImportStepRunner, LetterboxdImportStepRunner>();
        services.AddScoped<LetterboxdWatchedSynchronizer>();
        services.AddScoped<LetterboxdWatchedWriter>();
        services.AddScoped<LetterboxdSelectionsWriter>();
        services.AddScoped<LetterboxdLinkedCounter>();
        services.AddScoped<MovieListItemFactory>();
        services.AddScoped<WatchedHistoryReader>();
        services.AddScoped<TitleWatchers>();
        services.AddScoped<IWatchedSeenMarks, WatchedSeenMarks>();
        services.AddScoped<MemberProfileListReader>();
        services.AddScoped<ListSourceReader>();
        services.AddScoped<ShownProfiles>();
        services.AddScoped<PublicListReader>();
        services.AddScoped<PublicProfileContent>();
        services.AddScoped<AvatarPhotoWriter>();
        services.AddScoped<ProfileBannerWriter>();
        services.AddScoped<AvatarFrameMilestonesReader>();
        services.AddScoped<IOAuthProfilePhotoImporter, OAuthProfilePhotoImporter>();
        services.AddScoped<IEmailVerificationMailer, EmailVerificationMailer>();
        services.AddScoped<ISignInDeviceHandler, SignInDeviceHandler>();
        services.AddScoped<ISecurityAlertMailer, SecurityAlertMailer>();
        services.AddScoped<EventAudienceNotifier>();
        services.AddScoped<HostedNightsHandover>();
        services.AddScoped<IGuestHandover, GuestHandover>();
        services.AddScoped<IGroupNightAnnouncer, GroupNightAnnouncer>();
        services.AddScoped<MyEventSummaryEnricher>();
        services.AddScoped<FriendGroupShowcaseReader>();
        services.AddScoped<MySpaceSearch>();
        services.AddScoped<PublicListSearch>();
        services.AddScoped<FriendGroupNightsReader>();
        services.AddScoped<GroupYearReviewReader>();
        services.AddScoped<YearReviewNightsReader>();
        services.AddScoped<FrozenYearReviews>();
        services.AddScoped<GroupWatchlistReader>();
        services.AddScoped<IUsageRecorder, UsageRecorder>();
        services.AddScoped<IAdminAuditJournal, AdminAuditJournal>();
        services.AddScoped<IAdminAlerts, AdminAlerts>();
        services.AddScoped<AdminPasskeyChanges>();
        services.AddScoped<AccountAccessRevocation>();
        services.AddScoped<ModerationNotices>();
        services.AddScoped<IWinnerAnnouncer, WinnerAnnouncer>();
        services.AddScoped<IWinnerRuntimes, TmdbWinnerRuntimes>();
        services.AddScoped<IAgeLimitedTitles, TmdbAgeLimitedTitles>();
        services.AddScoped<IImposedThemeResolver, ImposedThemeResolver>();
        services.AddScoped<IWheelWinnerAnnouncement, WheelWinnerAnnouncement>();
        services.AddScoped<TwoFactorCodeCheck>();
        services.AddScoped<PasskeyCeremonyTokens>();
    }

    private static void RegisterHandlers(IServiceCollection services)
    {
        var handlerNamespace = "MoviePicker.Api.Application.UseCases";
        var types = typeof(ApplicationServiceCollectionExtensions).Assembly.GetTypes()
            .Where(t => t is { IsClass: true, IsAbstract: false }
                        && t.Namespace is not null
                        && t.Namespace.StartsWith(handlerNamespace, StringComparison.Ordinal)
                        && t.Name.EndsWith("Handler", StringComparison.Ordinal));

        RegisterHandlerTypes(services, types);
    }

    internal static void RegisterHandlerTypes(IServiceCollection services, IEnumerable<Type> handlerTypes)
    {
        var orphans = new List<string>();
        foreach (var type in handlerTypes)
        {
            var iface = type.GetInterfaces()
                .FirstOrDefault(i => i.Name == $"I{type.Name}");
            if (iface is null)
                orphans.Add(type.Name);
            else
                services.AddScoped(iface, type);
        }

        if (orphans.Count > 0)
        {
            throw new InvalidOperationException(
                "Handlers without a matching I{Name} interface (registration convention): "
                + string.Join(", ", orphans));
        }
    }
}
