using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Assistants;
using MoviePicker.Api.Infrastructure.Caching;
using MoviePicker.Api.Infrastructure.DoesTheDogDie;
using MoviePicker.Api.Infrastructure.Email;
using MoviePicker.Api.Infrastructure.GitHub;
using MoviePicker.Api.Infrastructure.Google;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Infrastructure.MovieOfTheNight;
using MoviePicker.Api.Infrastructure.Observability;
using MoviePicker.Api.Infrastructure.Posters;
using MoviePicker.Api.Infrastructure.Push;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Infrastructure.Tmdb;
using MoviePicker.Api.Infrastructure.Web;
using Polly.Telemetry;

namespace MoviePicker.Api.Infrastructure;

public static class OutboundClientsServiceCollectionExtensions
{
    private const string OutboundUserAgent = "MoviePicker-Api/1.0";
    private const int LongestTmdbAttemptSeconds = 10;

    private static readonly TimeSpan TmdbConnectionLifetime = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan TmdbConnectionIdleTimeout = TimeSpan.FromMinutes(5);

    public static IServiceCollection AddOutboundClients(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services.Configure<TelemetryOptions>(static options => options.SeverityProvider = OutboundResilience.SeverityOf);
        RegisterTmdbSearch(services, configuration);
        RegisterTriggerWarningSource(services, configuration);
        RegisterStreamingLinkSource(services, configuration);
        RegisterLetterboxdClient(services, configuration);
        RegisterLetterboxdImportDispatcher(services, configuration);
        RegisterLetterboxdRatingSource(services, configuration);
        RegisterLetterboxdTopSource(services, configuration);
        RegisterPosterStore(services, configuration);
        RegisterWebPush(services);
        RegisterProbes(services);
        RegisterGitHubClient(services);
        RegisterWebPageReaders(services);
        RegisterMasterKeyDecrypter(services);
        return services.AddEmailSender(configuration, environment);
    }

    internal static TimeSpan TmdbAttemptTimeout(MoviePickerOptions options) =>
        TimeSpan.FromSeconds(Math.Clamp(options.TmdbHttpTimeoutSeconds, 1, LongestTmdbAttemptSeconds));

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

    private static void RegisterPosterStore(IServiceCollection services, IConfiguration configuration)
    {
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

        if (MoviePickerOptionsBinding.IsPosterCacheEnabled(configuration))
            services.AddSingleton<IPosterImageStore, MongoPosterImageStore>();
        else
            services.AddSingleton<IPosterImageStore, DisabledPosterImageStore>();
    }

    private static void RegisterWebPush(IServiceCollection services)
    {
        services
            .AddHttpClient(WebPushSender.HttpClientName)
            .AddOutboundResiliencePerService(
                new OutboundPolicy(WebPushSender.AttemptTimeout, MaxRetryAttempts: 0),
                WebPushSender.PushServiceOf)
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { AllowAutoRedirect = false });
        services.AddSingleton<IPushNotificationSender, WebPushSender>();
    }

    private static void RegisterLetterboxdImportDispatcher(IServiceCollection services, IConfiguration configuration)
    {
        if (MoviePickerOptionsBinding.LetterboxdImportQueueOf(configuration) is null)
        {
            services.AddSingleton<ILetterboxdImportDispatcher, InProcessLetterboxdImportDispatcher>();
            return;
        }

        services.AddHttpClient<ILetterboxdImportDispatcher, CloudTasksLetterboxdImportDispatcher>(static client =>
            {
                client.BaseAddress = CloudTasksLetterboxdImportDispatcher.CloudTasksApi;
                client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
            })
            .AddOutboundResilience(new OutboundPolicy(CloudTasksLetterboxdImportDispatcher.AttemptTimeout))
            .AddHttpMessageHandler(static () => new GoogleMetadataAccessTokenHandler(TimeProvider.System));
    }

    private static void RegisterProbes(IServiceCollection services)
    {
        services.AddHttpClient(HttpServiceEndpointProbe.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(10));
        services.AddSingleton<IServiceEndpointProbe, HttpServiceEndpointProbe>();
        services.AddHttpClient<IServiceObjectiveSource, CloudMonitoringObjectiveSource>(static client =>
            {
                client.BaseAddress = CloudMonitoringObjectiveSource.MonitoringApi;
                client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
            })
            .AddOutboundResilience(new OutboundPolicy(CloudMonitoringObjectiveSource.AttemptTimeout))
            .AddHttpMessageHandler(static () => new GoogleMetadataAccessTokenHandler(TimeProvider.System));
    }

    private static void RegisterMasterKeyDecrypter(IServiceCollection services)
    {
        services.AddHttpClient(CloudKmsMasterKeyDecrypter.HttpClientName, static client =>
                client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent))
            .AddOutboundResilience(new OutboundPolicy(CloudKmsMasterKeyDecrypter.AttemptTimeout))
            .AddHttpMessageHandler(static () => new GoogleMetadataAccessTokenHandler(TimeProvider.System));
        services.AddSingleton<IMasterKeyDecrypter, CloudKmsMasterKeyDecrypter>();
    }

    private static void RegisterGitHubClient(IServiceCollection services)
    {
        services.AddHttpClient<IGitHubIssueClient, GitHubIssueClient>((sp, client) =>
        {
            var githubApiBaseUrl = sp.GetRequiredService<IOptions<MoviePickerOptions>>().Value.GitHubApiBaseUrl;
            client.BaseAddress = new Uri(githubApiBaseUrl);
            client.Timeout = TimeSpan.FromSeconds(10);
            client.DefaultRequestHeaders.UserAgent.ParseAdd(OutboundUserAgent);
            client.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
            client.DefaultRequestHeaders.Add("X-GitHub-Api-Version", "2022-11-28");
        });
    }

    private static void RegisterWebPageReaders(IServiceCollection services)
    {
        services.AddHttpClient(HttpWebShellSource.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(3));
        services.AddHttpClient(GoogleProfilePhotoSource.HttpClientName);
        services.AddHttpClient(AllowListedAssistantClientRegistry.HttpClientName, client => client.Timeout = TimeSpan.FromSeconds(5))
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });
        services.AddSingleton<IAssistantClientRegistry, AllowListedAssistantClientRegistry>();
        services.AddSingleton<IGoogleProfilePhotoSource, GoogleProfilePhotoSource>();
        services.AddSingleton<IWebShellSource, HttpWebShellSource>();
    }
}
