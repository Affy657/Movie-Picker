using Microsoft.AspNetCore.Mvc.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using MongoDB.Driver;
using MoviePicker.Api.Application.Avatars;
using MoviePicker.Api.Application.Banners;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.AnnounceWheelWinner;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;
using MoviePicker.Api.Application.UseCases.Auth.TwoFactor;
using MoviePicker.Api.Application.UseCases.AvatarFrames;
using MoviePicker.Api.Application.UseCases.CspReports;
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
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Assistants;
using MoviePicker.Api.Infrastructure.BackgroundServices;
using MoviePicker.Api.Infrastructure.Caching;
using MoviePicker.Api.Infrastructure.DoesTheDogDie;
using MoviePicker.Api.Infrastructure.Email;
using MoviePicker.Api.Infrastructure.GitHub;
using MoviePicker.Api.Infrastructure.Google;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.MovieOfTheNight;
using MoviePicker.Api.Infrastructure.Observability;
using MoviePicker.Api.Infrastructure.Persistence;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Infrastructure.Posters;
using MoviePicker.Api.Infrastructure.Push;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Infrastructure.Tmdb;
using MoviePicker.Api.Infrastructure.Web;
using Sentry;
using Sentry.Extensibility;

namespace MoviePicker.Api.Infrastructure;

public static class ServiceCollectionExtensions
{
    internal const string CorsPolicyFront = "Front";
    private const string OutboundUserAgent = "MoviePicker-Api/1.0";

    public static IServiceCollection AddMoviePicker(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services
            .AddOptions<MoviePickerOptions>()
            .Configure<IConfiguration>(ConfigureMoviePickerOptions);

        services.AddMemoryCache();
        services.AddSingleton<TmdbEntryCache>();
        services.AddSingleton<CatalogEntryCache>();
        services.AddSingleton<SingleFlight>();
        services.AddSingleton(sp => new SharedCacheReadThrough(
            sp.GetRequiredService<CatalogEntryCache>(),
            sp.GetRequiredService<ISharedCache>(),
            sp.GetRequiredService<SingleFlight>()));

        services.AddCors(o =>
            o.AddPolicy(
                CorsPolicyFront,
                p => p.ConfigureMoviePickerCors(configuration, environment)));

        var mongoUri = configuration["MONGODB_URI"] ?? string.Empty;
        var isTestContext =
            !string.IsNullOrWhiteSpace(configuration[EnvLoader.TestContextVariable])
            || EnvLoader.IsTestContext;
        RegisterRepositories(services, mongoUri, environment, isTestContext);
        RegisterTmdbSearch(services, configuration);
        RegisterTriggerWarningSource(services, configuration);
        RegisterStreamingLinkSource(services, configuration);

        services.AddHttpClient(
                PosterFetchHttp.ClientName,
                client =>
                {
                    client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
                    PreferHttp2(client);
                })
            .AddOutboundResilience(new OutboundPolicy(PosterFetchHttp.AttemptTimeout, AttemptReadsTheWholeBody: false))
            .ConfigurePrimaryHttpMessageHandler(
                static () => PooledTmdbHandler(System.Net.DecompressionMethods.None, allowAutoRedirect: false))
            .SetHandlerLifetime(Timeout.InfiniteTimeSpan);

        RegisterPosterStore(services, configuration);

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUserAccessor, CurrentUserAccessor>();
        services.AddScoped<IClientAddressAccessor, ClientAddressAccessor>();
        services.AddSingleton<IClientErrorFactory, ApiErrorClientErrorFactory>();

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IPasswordHasher, IdentityPasswordHasher>();
        services.AddSingleton<ISecretSealer, DataProtectionSecretSealer>();
        services.AddSingleton<IAdminDirectory, ConfiguredAdminDirectory>();
        services.AddEmailSender(configuration, environment);
        services
            .AddHttpClient(WebPushSender.HttpClientName)
            .AddOutboundResiliencePerService(
                new OutboundPolicy(WebPushSender.AttemptTimeout, MaxRetryAttempts: 0),
                WebPushSender.PushServiceOf)
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });
        services.AddSingleton<IPushNotificationSender, WebPushSender>();
        services.AddSingleton<IConfigurationManager<OpenIdConnectConfiguration>>(_ =>
            new ConfigurationManager<OpenIdConnectConfiguration>(
                GoogleOidcSchedulerTokenValidator.GoogleDiscoveryDocument,
                new OpenIdConnectConfigurationRetriever(),
                new HttpDocumentRetriever { RequireHttps = true }));
        services.AddSingleton<IGoogleOidcSchedulerTokenValidator, GoogleOidcSchedulerTokenValidator>();
        services.AddSingleton<ISchedulerCallerAuthenticator, SchedulerCallerAuthenticator>();
        services.AddScoped<IEventReminderPass, EventReminderPass>();
        services.AddScoped<IYearReviewAnnouncementPass, YearReviewAnnouncementPass>();
        services.AddScoped<IYearReviewFreezePass, YearReviewFreezePass>();
        services.AddScoped<IStreamingArrivalPass, StreamingArrivalPass>();
        services.AddScoped<IRatingReminderPass, RatingReminderPass>();
        services.AddScoped<INotificationOutboxPass, NotificationOutboxPass>();
        services.AddScoped<IRecurringEventPass, RecurringEventPass>();
        services.AddScoped<IFinishedEventWatchlistPass, FinishedEventWatchlistPass>();
        services.AddHttpClient(HttpWebShellSource.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(3));
        services.AddHttpClient(GoogleProfilePhotoSource.HttpClientName);
        services.AddHttpClient(AllowListedAssistantClientRegistry.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(5))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
        services.AddSingleton<IAssistantClientRegistry, AllowListedAssistantClientRegistry>();
        services.AddSingleton(sp => new AssistantEndpoints(sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value.ResolvedApiBaseUrl()));
        services.AddSingleton<IGoogleProfilePhotoSource, GoogleProfilePhotoSource>();
        services.AddSingleton<IWebShellSource, HttpWebShellSource>();
        services.AddScoped<ICatalogWarmPass, CatalogWarmPass>();
        services.AddHttpClient(HttpServiceEndpointProbe.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(10));
        services.AddSingleton<IServiceEndpointProbe, HttpServiceEndpointProbe>();
        services.AddScoped<IServiceStatusProbePass, ServiceStatusProbePass>();
        services.AddHttpClient<IServiceObjectiveSource, CloudMonitoringObjectiveSource>(static client =>
            {
                client.BaseAddress = CloudMonitoringObjectiveSource.MonitoringApi;
                client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
            })
            .AddOutboundResilience(new OutboundPolicy(CloudMonitoringObjectiveSource.AttemptTimeout))
            .AddHttpMessageHandler(static () => new GoogleMetadataAccessTokenHandler(TimeProvider.System));

        var runsRemindersInProcess = environment.IsDevelopment()
            || IsInProcessRemindersEnabled(configuration);
        if (runsRemindersInProcess)
            services.AddHostedService<EventReminderService>();

        RegisterLetterboxdClient(services, configuration);
        RegisterLetterboxdRatingSource(services, configuration);
        RegisterLetterboxdTopSource(services, configuration);
        services.AddSingleton<LetterboxdTopRefreshGate>();
        services.AddScoped<ILetterboxdTopRefresher, LetterboxdTopRefresher>();

        services.AddHttpClient<IGitHubIssueClient, GitHubIssueClient>((sp, client) =>
        {
            var githubApiBaseUrl = sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value.GitHubApiBaseUrl;
            client.BaseAddress = new Uri(githubApiBaseUrl);
            client.Timeout = TimeSpan.FromSeconds(10);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
            client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
            client.DefaultRequestHeaders.Add("X-GitHub-Api-Version", "2022-11-28");
        });

        RegisterHandlers(services);
        services.AddOptions<EventLiveOptions>();
        services.AddSingleton<IEventLiveFeed, EventLiveHub>();
        services.AddSingleton<EventStreamGate>();

        services.AddScoped<SharedRateLimitFilter>();
        services.AddScoped<ISharedQuota, CounterSharedQuota>();
        services.AddSingleton<ValidationErrorFilter>();
        services.AddSingleton<MoviePickerExceptionFilter>();

#if DEBUG
        if (environment.IsDevelopment())
            services.AddDevelopmentSeed(configuration);
#endif

        return services;
    }

    private const int DefaultMaxConnectionPoolSize = 20;
    private const int WarmConnections = 4;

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

    private static bool IsInProcessRemindersEnabled(IConfiguration cfg) =>
        ConfigurationFlags.IsEnabled(cfg["IN_PROCESS_REMINDERS_ENABLED"], defaultValue: false);

    private static void ConfigureMoviePickerOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        opts.MongoDbUri = cfg["MONGODB_URI"] ?? string.Empty;
        ConfigureTmdbOptions(opts, cfg);
        ConfigureShowcaseOptions(opts, cfg);
        ConfigurePosterOptions(opts, cfg);
        ConfigurePublicBaseUrls(opts, cfg);
        ConfigureEmailOptions(opts, cfg);
        ConfigureVapidOptions(opts, cfg);

        var kofiToken = cfg["KOFI_WEBHOOK_TOKEN"];
        if (!string.IsNullOrWhiteSpace(kofiToken))
            opts.KofiWebhookToken = kofiToken.Trim();

        var schedulerAudience = cfg["SCHEDULER_OIDC_AUDIENCE"];
        opts.SchedulerOidcAudience = string.IsNullOrWhiteSpace(schedulerAudience) ? null : schedulerAudience.Trim().TrimEnd('/');
        var schedulerServiceAccount = cfg["SCHEDULER_OIDC_SERVICE_ACCOUNT"];
        opts.SchedulerOidcServiceAccount = string.IsNullOrWhiteSpace(schedulerServiceAccount) ? null : schedulerServiceAccount.Trim();

        opts.InProcessRemindersEnabled = IsInProcessRemindersEnabled(cfg);
        opts.AdminUserIds = ConfiguredAdminDirectory.ParseIds(cfg["ADMIN_USER_IDS"]);

        ConfigureGitHubOptions(opts, cfg);

        var doesTheDogDieApiKey = cfg["DOES_THE_DOG_DIE_API_KEY"];
        opts.DoesTheDogDieApiKey = string.IsNullOrWhiteSpace(doesTheDogDieApiKey) ? null : doesTheDogDieApiKey.Trim();

        var movieOfTheNightApiKey = cfg["MOVIE_OF_THE_NIGHT_API_KEY"];
        opts.MovieOfTheNightApiKey = string.IsNullOrWhiteSpace(movieOfTheNightApiKey) ? null : movieOfTheNightApiKey.Trim();
    }

    private static void ConfigurePublicBaseUrls(MoviePickerOptions opts, IConfiguration cfg)
    {
        var webBase = cfg["PUBLIC_WEB_BASE_URL"];
        if (!string.IsNullOrWhiteSpace(webBase))
            opts.PublicWebBaseUrl = webBase.Trim().TrimEnd('/');
        var apiBase = cfg["PUBLIC_API_BASE_URL"];
        if (!string.IsNullOrWhiteSpace(apiBase))
            opts.PublicApiBaseUrl = apiBase.Trim().TrimEnd('/');
    }

    private static void ConfigureGitHubOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        var token = cfg["GITHUB_TOKEN"];
        opts.GitHubToken = string.IsNullOrWhiteSpace(token) ? null : token.Trim();
        var owner = cfg["GITHUB_REPO_OWNER"];
        if (!string.IsNullOrWhiteSpace(owner))
            opts.GitHubRepoOwner = owner.Trim();
        var repo = cfg["GITHUB_REPO_NAME"];
        if (!string.IsNullOrWhiteSpace(repo))
            opts.GitHubRepoName = repo.Trim();
    }

    private static void ConfigureTmdbOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        var key = cfg["TMDB_API_KEY"];
        opts.TmdbApiKey = string.IsNullOrWhiteSpace(key) ? null : key;
        var readAccessToken = cfg["TMDB_READ_ACCESS_TOKEN"];
        opts.TmdbReadAccessToken = string.IsNullOrWhiteSpace(readAccessToken) ? null : readAccessToken.Trim();
        var region = cfg["TMDB_WATCH_REGION"];
        opts.TmdbWatchProvidersRegion = string.IsNullOrWhiteSpace(region) ? MoviePickerOptions.DefaultWatchProvidersRegion : region.Trim();
        if (int.TryParse(cfg["TMDB_ENRICHMENT_CACHE_HOURS"], out var hours) && hours > 0)
            opts.TmdbEnrichmentCacheHours = hours;
        if (int.TryParse(cfg["TMDB_SEARCH_MAX_PROVIDER_LOOKUPS"], out var maxLp) && maxLp >= 0)
            opts.TmdbSearchMaxWatchProviderLookups = maxLp;
        if (int.TryParse(cfg["TMDB_LIST_ENRICHMENT_MAX_PARALLEL"], out var par) && par > 0)
            opts.TmdbListEnrichmentMaxParallelism = Math.Min(par, 16);
        if (int.TryParse(cfg["TMDB_BATCH_ENRICHMENT_MAX_FETCH"], out var batch) && batch > 0)
            opts.TmdbBatchEnrichmentMaxFetch = Math.Min(batch, 500);
        if (int.TryParse(cfg["TMDB_HTTP_TIMEOUT_SECONDS"], out var timeout) && timeout > 0)
            opts.TmdbHttpTimeoutSeconds = timeout;
        if (int.TryParse(cfg["TMDB_FAILURE_CACHE_MINUTES"], out var failTtl) && failTtl > 0)
            opts.TmdbFailureCacheMinutes = failTtl;
    }

    private static void ConfigureShowcaseOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        if (int.TryParse(cfg["MOST_PROPOSED_MIN_EVENT_COUNT"], out var minEvents) && minEvents > 0)
            opts.MostProposedMinEventCount = minEvents;
        if (int.TryParse(cfg["MOST_PROPOSED_MIN_DISTINCT_MOVIES"], out var minMovies) && minMovies > 0)
            opts.MostProposedMinDistinctMovies = Math.Min(minMovies, MovieShowcaseCatalog.MostProposedLimit);
    }

    private static void ConfigurePosterOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        opts.PosterCacheEnabled = GetPosterCacheEnabledFlag(cfg);
        if (int.TryParse(cfg["POSTER_CACHE_TTL_DAYS"], out var pttl) && pttl > 0)
            opts.PosterCacheTtlDays = pttl;
        if (int.TryParse(cfg["POSTER_CACHE_MAX_BYTES"], out var pmax) && pmax >= 4096)
            opts.PosterCacheMaxBytes = pmax;
    }

    private static void ConfigureEmailOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        var emailProvider = cfg["EMAIL_PROVIDER"];
        if (!string.IsNullOrWhiteSpace(emailProvider))
            opts.EmailProvider = emailProvider.Trim().ToLowerInvariant();
        var fromAddress = cfg["EMAIL_FROM_ADDRESS"];
        if (!string.IsNullOrWhiteSpace(fromAddress))
            opts.EmailFromAddress = fromAddress.Trim();
        var fromName = cfg["EMAIL_FROM_NAME"];
        if (!string.IsNullOrWhiteSpace(fromName))
            opts.EmailFromName = fromName.Trim();
        var contactAddress = cfg["CONTACT_EMAIL_ADDRESS"];
        if (!string.IsNullOrWhiteSpace(contactAddress))
            opts.ContactEmailAddress = contactAddress.Trim();
        var resendKey = cfg["RESEND_API_KEY"];
        opts.ResendApiKey = string.IsNullOrWhiteSpace(resendKey) ? null : resendKey;
        var resendBase = cfg["RESEND_API_BASE_URL"];
        if (!string.IsNullOrWhiteSpace(resendBase))
            opts.ResendApiBaseUrl = resendBase.Trim().TrimEnd('/');
    }

    private static void ConfigureVapidOptions(MoviePickerOptions opts, IConfiguration cfg)
    {
        var vapidPub = cfg["VAPID_PUBLIC_KEY"];
        if (!string.IsNullOrWhiteSpace(vapidPub))
            opts.VapidPublicKey = StripNonBase64Url(vapidPub);
        var vapidPriv = cfg["VAPID_PRIVATE_KEY"];
        if (!string.IsNullOrWhiteSpace(vapidPriv))
            opts.VapidPrivateKey = StripNonBase64Url(vapidPriv);
        var vapidSubject = cfg["VAPID_SUBJECT"];
        if (!string.IsNullOrWhiteSpace(vapidSubject))
            opts.VapidSubject = vapidSubject.Trim();
    }

    private static readonly string[] SharedDatabaseNames = ["moviepicker", "moviepicker_dev"];

    internal const string MissingMongoUriMessage =
        "MONGODB_URI is not set: the API only runs on MongoDB. "
        + "On a workstation, start the local replica set with "
        + "`node scripts/mongo-replica-set.mjs --container movie-picker-mongo-test --port 27018` "
        + "(the container of `pnpm run test:api:mongo`), then set "
        + "MONGODB_URI=mongodb://127.0.0.1:27018/moviepicker_local?directConnection=true, "
        + "in the root .env or on the command line. See docs/development.md.";

    private static void RegisterRepositories(
        IServiceCollection services,
        string mongoUri,
        IHostEnvironment environment,
        bool isTestContext)
    {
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
        services.AddDataMigrations();
    }

    private static void RegisterLetterboxdClient(IServiceCollection services, IConfiguration configuration)
    {
        if (string.Equals(configuration["E2E_STUB_LETTERBOXD"], "1", StringComparison.Ordinal))
        {
            services.AddSingleton<ILetterboxdWatchlistClient, StubLetterboxdWatchlistClient>();
            return;
        }

        services.AddHttpClient<ILetterboxdWatchlistClient, LetterboxdWatchlistClient>(
                LetterboxdWatchlistClient.ConfigureHttpClient)
            .AddOutboundResilience(new OutboundPolicy(LetterboxdWatchlistClient.AttemptTimeout));
    }

    private static void RegisterLetterboxdRatingSource(IServiceCollection services, IConfiguration configuration)
    {
        if (string.Equals(configuration["E2E_STUB_LETTERBOXD"], "1", StringComparison.Ordinal))
        {
            services.AddSingleton<ILetterboxdRatingSource, StubLetterboxdRatingSource>();
            return;
        }

        services.AddHttpClient<ILetterboxdRatingSource, LetterboxdRatingClient>(LetterboxdRatingClient.ConfigureHttpClient)
            .AddOutboundResilience(new OutboundPolicy(LetterboxdRatingClient.AttemptTimeout))
            .ConfigurePrimaryHttpMessageHandler(static () => new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                AutomaticDecompression = System.Net.DecompressionMethods.All,
            });
    }

    private static void RegisterLetterboxdTopSource(IServiceCollection services, IConfiguration configuration)
    {
        if (string.Equals(configuration["E2E_STUB_LETTERBOXD"], "1", StringComparison.Ordinal))
        {
            services.AddSingleton<ILetterboxdTopSource, StubLetterboxdTopSource>();
            return;
        }

        services.AddHttpClient<ILetterboxdTopSource, LetterboxdTopClient>(LetterboxdTopClient.ConfigureHttpClient)
            .AddOutboundResilience(new OutboundPolicy(LetterboxdTopClient.AttemptTimeout))
            .ConfigurePrimaryHttpMessageHandler(static () => new SocketsHttpHandler
            {
                AllowAutoRedirect = false,
                AutomaticDecompression = System.Net.DecompressionMethods.All,
            });
    }

    private static readonly TimeSpan TmdbConnectionLifetime = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan TmdbConnectionIdleTimeout = TimeSpan.FromMinutes(5);

    private static SocketsHttpHandler PooledTmdbHandler(System.Net.DecompressionMethods decompression, bool allowAutoRedirect) =>
        new()
        {
            AllowAutoRedirect = allowAutoRedirect,
            AutomaticDecompression = decompression,
            PooledConnectionLifetime = TmdbConnectionLifetime,
            PooledConnectionIdleTimeout = TmdbConnectionIdleTimeout,
        };

    private static void PreferHttp2(HttpClient client)
    {
        client.DefaultRequestVersion = System.Net.HttpVersion.Version20;
        client.DefaultVersionPolicy = HttpVersionPolicy.RequestVersionOrLower;
    }

    private static void RegisterTriggerWarningSource(IServiceCollection services, IConfiguration configuration)
    {
        if (string.Equals(configuration["E2E_STUB_TMDB"], "1", StringComparison.Ordinal))
        {
            services.AddSingleton<ITriggerWarningSource, StubTriggerWarningSource>();
            return;
        }

        services.AddHttpClient<ITriggerWarningSource, DoesTheDogDieClient>(static (sp, client) =>
        {
            client.BaseAddress = new Uri(sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value.DoesTheDogDieApiBaseUrl);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
        }).AddOutboundResilience(new OutboundPolicy(DoesTheDogDieClient.AttemptTimeout, MaxRetryAttempts: 0));
    }

    private static void RegisterStreamingLinkSource(IServiceCollection services, IConfiguration configuration)
    {
        if (string.Equals(configuration["E2E_STUB_TMDB"], "1", StringComparison.Ordinal))
        {
            services.AddSingleton<IStreamingLinkSource, StubStreamingLinkSource>();
            return;
        }

        services.AddHttpClient<IStreamingLinkSource, MovieOfTheNightClient>(static (sp, client) =>
        {
            client.BaseAddress = new Uri(sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value.MovieOfTheNightApiBaseUrl);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
        }).AddOutboundResilience(new OutboundPolicy(MovieOfTheNightClient.AttemptTimeout, MaxRetryAttempts: 0));
    }

    private static void RegisterTmdbSearch(IServiceCollection services, IConfiguration configuration)
    {
        if (string.Equals(configuration["E2E_STUB_TMDB"], "1", StringComparison.Ordinal))
        {
            services.AddSingleton<ITmdbMovieSearch, StubTmdbMovieSearch>();
            return;
        }

        services.AddTransient<TmdbAuthenticationHandler>();
        services.AddSingleton(static _ => TmdbRequestBudget.Default());
        services.AddHttpClient(nameof(TmdbMovieSearch), PreferHttp2)
            .AddOutboundResilience(OutboundPolicy.TimedByAnInnerHandler())
            .AddHttpMessageHandler(static sp => new TmdbThrottleHandler(sp.GetRequiredService<TmdbRequestBudget>()))
            .AddHttpMessageHandler(static sp => new RequestTimeoutHandler(
                TmdbAttemptTimeout(sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value)))
            .AddHttpMessageHandler<TmdbAuthenticationHandler>()
            .ConfigurePrimaryHttpMessageHandler(static () => PooledTmdbHandler(
                System.Net.DecompressionMethods.GZip
                    | System.Net.DecompressionMethods.Deflate
                    | System.Net.DecompressionMethods.Brotli,
                allowAutoRedirect: true))
            .SetHandlerLifetime(Timeout.InfiniteTimeSpan)
            .AddTypedClient<ITmdbMovieSearch>(static (http, sp) => new TmdbMovieSearch(
                http,
                sp.GetRequiredService<IOptions<MoviePickerOptions>>(),
                sp.GetRequiredService<TmdbEntryCache>(),
                sp.GetRequiredService<ISharedCache>(),
                sp.GetRequiredService<SingleFlight>(),
                sp.GetRequiredService<ILogger<TmdbMovieSearch>>()));
    }

    private const int LongestTmdbAttemptSeconds = 10;

    internal static TimeSpan TmdbAttemptTimeout(MoviePickerOptions options) =>
        TimeSpan.FromSeconds(Math.Clamp(options.TmdbHttpTimeoutSeconds, 1, LongestTmdbAttemptSeconds));

    private static void RegisterPosterStore(IServiceCollection services, IConfiguration configuration)
    {
        if (GetPosterCacheEnabledFlag(configuration))
            services.AddSingleton<IPosterImageStore, MongoPosterImageStore>();
        else
            services.AddSingleton<IPosterImageStore, DisabledPosterImageStore>();
    }

    private static bool GetPosterCacheEnabledFlag(IConfiguration configuration) =>
        ConfigurationFlags.IsEnabled(configuration["POSTER_CACHE_ENABLED"], defaultValue: true);

    private static void RegisterHandlers(IServiceCollection services)
    {
        services.AddSingleton(LetterboxdSyncBudget.Within(RequestTimeoutPolicies.LongRunningBudget));
        services.AddScoped<LetterboxdWatchlistSynchronizer>();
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
        services.AddScoped<PublicListReader>();
        services.AddScoped<PublicProfileContent>();
        services.AddScoped<AvatarPhotoWriter>();
        services.AddScoped<ProfileBannerWriter>();
        services.AddScoped<AvatarFrameMilestonesReader>();
        services.AddScoped<IOAuthProfilePhotoImporter, OAuthProfilePhotoImporter>();
        services.AddScoped<IEmailVerificationMailer, EmailVerificationMailer>();
        services.AddScoped<ISignInDeviceHandler, SignInDeviceHandler>();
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
        services.AddScoped<ModerationNotices>();
        services.AddSingleton<ICspViolationSink>(provider =>
            new SentryCspViolationSink(provider.GetService<IHub>() ?? HubAdapter.Instance, provider.GetRequiredService<TimeProvider>()));
        services.AddScoped<IWinnerAnnouncer, WinnerAnnouncer>();
        services.AddScoped<IWinnerRuntimes, TmdbWinnerRuntimes>();
        services.AddScoped<IAgeLimitedTitles, TmdbAgeLimitedTitles>();
        services.AddScoped<IImposedThemeResolver, ImposedThemeResolver>();
        services.AddScoped<IWheelWinnerAnnouncement, WheelWinnerAnnouncement>();
        services.AddScoped<TwoFactorCodeCheck>();
        services.AddScoped<PasskeyCeremonyTokens>();
        services.AddSingleton<IPasskeyCeremony, Fido2PasskeyCeremony>();

        var handlerNamespace = "MoviePicker.Api.Application.UseCases";
        var types = typeof(ServiceCollectionExtensions).Assembly.GetTypes()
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

    private static string StripNonBase64Url(string s) =>
        new(s.Where(c => c is (>= 'A' and <= 'Z') or (>= 'a' and <= 'z') or (>= '0' and <= '9') or '-' or '_').ToArray());
}
