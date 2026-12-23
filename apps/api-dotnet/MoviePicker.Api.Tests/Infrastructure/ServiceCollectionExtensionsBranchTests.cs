using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure;
using MoviePicker.Api.Infrastructure.BackgroundServices;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Infrastructure.Persistence;
using MoviePicker.Api.Infrastructure.Posters;
using MoviePicker.Api.Infrastructure.Push;
using MoviePicker.Api.Infrastructure.Tmdb;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure;

public sealed class ServiceCollectionExtensionsBranchTests
{
    private sealed class FakeEnv : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private const string UnitTestMongoUri = "mongodb://localhost:27017/moviepicker_unit";

    private static ServiceCollection Wire(
        Dictionary<string, string?> config,
        string? environmentName = null)
    {
        var environment = environmentName ?? Environments.Development;
        config.TryAdd("MONGODB_URI", UnitTestMongoUri);
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(config).Build();
        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(configuration);
        services.AddMoviePicker(configuration, new FakeEnv { EnvironmentName = environment });
        return services;
    }

    private static MoviePickerOptions OptionsFrom(Dictionary<string, string?> config)
    {
        using var provider = Wire(config).BuildServiceProvider();
        return provider.GetRequiredService<IOptions<MoviePickerOptions>>().Value;
    }

    private static bool HasHostedService<THostedService>(IServiceCollection services) =>
        services.Any(d =>
            d.ServiceType == typeof(IHostedService)
            && d.ImplementationType == typeof(THostedService));

    private static HttpMessageHandler PrimaryHandlerOf(string clientName)
    {
        using var provider = Wire([]).BuildServiceProvider();
        var handler = provider.GetRequiredService<IHttpMessageHandlerFactory>().CreateHandler(clientName);
        while (handler is DelegatingHandler delegating)
            handler = delegating.InnerHandler!;
        return handler;
    }

    private static Type? ImplOf<TService>(IServiceCollection services) =>
        services.LastOrDefault(d => d.ServiceType == typeof(TService))?.ImplementationType;

    [Fact]
    public void Development_RunsTheReminderPassInProcess()
    {
        Assert.True(HasHostedService<EventReminderService>(Wire([], Environments.Development)));
    }

    [Fact]
    public void Production_WithoutTheFlag_LeavesRemindersToTheScheduler()
    {
        Assert.False(HasHostedService<EventReminderService>(Wire([], Environments.Production)));
    }

    [Theory]
    [InlineData("1", true)]
    [InlineData("true", true)]
    [InlineData("TRUE", true)]
    [InlineData("0", false)]
    [InlineData("false", false)]
    [InlineData("", false)]
    [InlineData("   ", false)]
    [InlineData("oui", false)]
    public void Production_HonoursTheInProcessRemindersFlag(string flag, bool expected)
    {
        var services = Wire(
            new Dictionary<string, string?> { ["IN_PROCESS_REMINDERS_ENABLED"] = flag },
            Environments.Production);

        Assert.Equal(expected, HasHostedService<EventReminderService>(services));
        Assert.Equal(
            expected,
            OptionsFrom(new Dictionary<string, string?> { ["IN_PROCESS_REMINDERS_ENABLED"] = flag })
                .InProcessRemindersEnabled);
    }

    [Fact]
    public void LetterboxdStubFlag_ReplacesTheRealClient()
    {
        var services = Wire(new Dictionary<string, string?> { ["E2E_STUB_LETTERBOXD"] = "1" });

        Assert.Equal(typeof(StubLetterboxdWatchlistClient), ImplOf<ILetterboxdWatchlistClient>(services));
    }

    [Fact]
    public void LetterboxdStubFlag_ReplacesTheRealRatingSource()
    {
        var services = Wire(new Dictionary<string, string?> { ["E2E_STUB_LETTERBOXD"] = "1" });

        Assert.Equal(typeof(StubLetterboxdRatingSource), ImplOf<ILetterboxdRatingSource>(services));
    }

    [Fact]
    public void LetterboxdRatingSource_ReadsLetterboxdWithAShortTimeoutAndNeverFollowsARedirectItself()
    {
        using var provider = Wire([]).BuildServiceProvider();

        var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(ILetterboxdRatingSource));
        HttpMessageHandler handler = provider.GetRequiredService<IHttpMessageHandlerFactory>().CreateHandler(nameof(ILetterboxdRatingSource));
        while (handler is DelegatingHandler delegating)
            handler = delegating.InnerHandler!;

        Assert.Equal(TimeSpan.FromSeconds(5), LetterboxdRatingClient.AttemptTimeout);
        Assert.Equal(TimeSpan.FromSeconds(12), client.Timeout);
        Assert.False(Assert.IsType<SocketsHttpHandler>(handler).AllowAutoRedirect);
    }

    [Fact]
    public void WithoutTheLetterboxdStubFlag_TheRealClientIsWiredOnHttp()
    {
        var services = Wire([]);

        Assert.Null(ImplOf<ILetterboxdWatchlistClient>(services));
        Assert.Contains(services, d => d.ServiceType == typeof(ILetterboxdWatchlistClient));
    }

    [Fact]
    public void PosterCacheEnabled_StoresPostersInMongo()
    {
        var services = Wire([]);

        Assert.Equal(typeof(MongoPosterImageStore), ImplOf<IPosterImageStore>(services));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("false")]
    [InlineData("FALSE")]
    public void PosterCacheDisabled_BeatsTheMongoBranch(string flag)
    {
        var services = Wire(new Dictionary<string, string?> { ["POSTER_CACHE_ENABLED"] = flag });

        Assert.Equal(typeof(DisabledPosterImageStore), ImplOf<IPosterImageStore>(services));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("1")]
    [InlineData("true")]
    public void PosterCacheFlagAbsentOrTruthy_KeepsTheCacheOn(string? flag)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["POSTER_CACHE_ENABLED"] = flag });

        Assert.True(options.PosterCacheEnabled);
    }

    [Fact]
    public void TmdbRegion_FallsBackToFranceAndIsTrimmed()
    {
        Assert.Equal("FR", OptionsFrom([]).TmdbWatchProvidersRegion);
        Assert.Equal(
            "FR",
            OptionsFrom(new Dictionary<string, string?> { ["TMDB_WATCH_REGION"] = "  " })
                .TmdbWatchProvidersRegion);
        Assert.Equal(
            "BE",
            OptionsFrom(new Dictionary<string, string?> { ["TMDB_WATCH_REGION"] = " BE " })
                .TmdbWatchProvidersRegion);
    }

    [Fact]
    public void BlankTmdbApiKey_ReadsAsAbsent()
    {
        Assert.Null(OptionsFrom(new Dictionary<string, string?> { ["TMDB_API_KEY"] = "   " }).TmdbApiKey);
        Assert.Equal(
            "abc",
            OptionsFrom(new Dictionary<string, string?> { ["TMDB_API_KEY"] = "abc" }).TmdbApiKey);
    }

    [Theory]
    [InlineData("72", 72)]
    [InlineData("0", 48)]
    [InlineData("-3", 48)]
    [InlineData("pas-un-nombre", 48)]
    [InlineData(null, 48)]
    public void TmdbEnrichmentCacheHours_KeepsItsDefaultOnAnyInvalidValue(string? raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["TMDB_ENRICHMENT_CACHE_HOURS"] = raw });

        Assert.Equal(expected, options.TmdbEnrichmentCacheHours);
    }

    [Theory]
    [InlineData("0", 0)]
    [InlineData("25", 25)]
    [InlineData("-1", 10)]
    [InlineData("bruit", 10)]
    public void TmdbSearchMaxProviderLookups_AcceptsZeroButNotNegatives(string raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["TMDB_SEARCH_MAX_PROVIDER_LOOKUPS"] = raw });

        Assert.Equal(expected, options.TmdbSearchMaxWatchProviderLookups);
    }

    [Theory]
    [InlineData("4", 4)]
    [InlineData("64", 16)]
    [InlineData("0", 8)]
    public void TmdbListEnrichmentParallelism_IsCappedAtSixteen(string raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["TMDB_LIST_ENRICHMENT_MAX_PARALLEL"] = raw });

        Assert.Equal(expected, options.TmdbListEnrichmentMaxParallelism);
    }

    [Theory]
    [InlineData("12", 12)]
    [InlineData("0", 3)]
    public void TmdbHttpTimeout_KeepsItsDefaultOnAnInvalidValue(string raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["TMDB_HTTP_TIMEOUT_SECONDS"] = raw });

        Assert.Equal(expected, options.TmdbHttpTimeoutSeconds);
    }

    [Theory]
    [InlineData("30", 30)]
    [InlineData("0", 5)]
    public void TmdbFailureCacheMinutes_KeepsItsDefaultOnAnInvalidValue(string raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["TMDB_FAILURE_CACHE_MINUTES"] = raw });

        Assert.Equal(expected, options.TmdbFailureCacheMinutes);
    }

    [Theory]
    [InlineData("1", 1, 1)]
    [InlineData("0", 2, 20)]
    [InlineData("x", 2, 20)]
    public void MostProposedFloors_KeepTheirDefaultsOnAnInvalidValue(
        string raw,
        int expectedEventCount,
        int expectedDistinctMovies)
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["MOST_PROPOSED_MIN_EVENT_COUNT"] = raw,
            ["MOST_PROPOSED_MIN_DISTINCT_MOVIES"] = raw,
        });

        Assert.Equal(expectedEventCount, options.MostProposedMinEventCount);
        Assert.Equal(expectedDistinctMovies, options.MostProposedMinDistinctMovies);
    }

    [Fact]
    public void MostProposedDistinctMoviesFloor_NeverExceedsTheRankingSize()
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["MOST_PROPOSED_MIN_DISTINCT_MOVIES"] = "150",
        });

        Assert.Equal(MovieShowcaseCatalog.MostProposedLimit, options.MostProposedMinDistinctMovies);
    }

    [Theory]
    [InlineData("7", 7)]
    [InlineData("0", 30)]
    public void PosterCacheTtl_KeepsItsDefaultOnAnInvalidValue(string raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["POSTER_CACHE_TTL_DAYS"] = raw });

        Assert.Equal(expected, options.PosterCacheTtlDays);
    }

    [Theory]
    [InlineData("4096", 4096)]
    [InlineData("4095", 524_288)]
    public void PosterCacheMaxBytes_RefusesAnythingUnderFourKilobytes(string raw, int expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?> { ["POSTER_CACHE_MAX_BYTES"] = raw });

        Assert.Equal(expected, options.PosterCacheMaxBytes);
    }

    [Fact]
    public void PublicWebBaseUrl_IsTrimmedOfItsTrailingSlash()
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["PUBLIC_WEB_BASE_URL"] = "  https://www.movie-picker.fr/  "
        });

        Assert.Equal("https://www.movie-picker.fr", options.PublicWebBaseUrl);
    }

    [Fact]
    public void PublicWebBaseUrl_BlankKeepsTheDefault()
    {
        Assert.Equal("https://www.movie-picker.fr", OptionsFrom([]).PublicWebBaseUrl);
        Assert.Equal(
            "https://www.movie-picker.fr",
            OptionsFrom(new Dictionary<string, string?> { ["PUBLIC_WEB_BASE_URL"] = "  " }).PublicWebBaseUrl);
    }

    [Fact]
    public void PublicApiBaseUrl_IsTrimmedOfItsTrailingSlash()
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["PUBLIC_API_BASE_URL"] = "  https://api.staging.example/  "
        });

        Assert.Equal("https://api.staging.example", options.ResolvedApiBaseUrl());
    }

    [Fact]
    public void PublicApiBaseUrl_BlankKeepsThePublicApiOfProduction()
    {
        Assert.Equal("https://api.movie-picker.fr", OptionsFrom([]).ResolvedApiBaseUrl());
        Assert.Equal(
            "https://api.movie-picker.fr",
            OptionsFrom(new Dictionary<string, string?> { ["PUBLIC_API_BASE_URL"] = "  " }).ResolvedApiBaseUrl());
    }

    [Fact]
    public void SchedulerOidc_BlankReadsAsAbsent_AudienceLosesItsTrailingSlash()
    {
        Assert.Null(OptionsFrom([]).SchedulerOidcAudience);
        Assert.Null(OptionsFrom([]).SchedulerOidcServiceAccount);
        Assert.Null(OptionsFrom(new Dictionary<string, string?> { ["SCHEDULER_OIDC_AUDIENCE"] = "  " }).SchedulerOidcAudience);
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["SCHEDULER_OIDC_AUDIENCE"] = " https://api.movie-picker.fr/ ",
            ["SCHEDULER_OIDC_SERVICE_ACCOUNT"] = " scheduler@project.iam.gserviceaccount.com "
        });
        Assert.Equal("https://api.movie-picker.fr", options.SchedulerOidcAudience);
        Assert.Equal("scheduler@project.iam.gserviceaccount.com", options.SchedulerOidcServiceAccount);
    }

    [Fact]
    public void LetterboxdImportQueue_BlankReadsAsAbsent_AndRunsTheStepsInProcess()
    {
        Assert.Null(OptionsFrom(new Dictionary<string, string?> { ["LETTERBOXD_IMPORT_QUEUE"] = "  " }).LetterboxdImportQueue);
        Assert.Equal(
            "projects/p/locations/l/queues/q",
            OptionsFrom(new Dictionary<string, string?> { ["LETTERBOXD_IMPORT_QUEUE"] = " /projects/p/locations/l/queues/q/ " }).LetterboxdImportQueue);

        Assert.Equal(typeof(InProcessLetterboxdImportDispatcher), ImplOf<ILetterboxdImportDispatcher>(Wire([])));
    }

    [Fact]
    public void KofiWebhookToken_BlankKeepsItAbsentAndIsOtherwiseTrimmed()
    {
        Assert.Null(OptionsFrom(new Dictionary<string, string?> { ["KOFI_WEBHOOK_TOKEN"] = "  " }).KofiWebhookToken);
        Assert.Equal(
            "jeton",
            OptionsFrom(new Dictionary<string, string?> { ["KOFI_WEBHOOK_TOKEN"] = " jeton " }).KofiWebhookToken);
    }

    [Fact]
    public void ContactEmailAddress_IsThePublicContactUnlessConfigured()
    {
        Assert.Equal("contact@movie-picker.fr", OptionsFrom([]).ContactEmailAddress);
        Assert.Equal(
            "moderation@example.test",
            OptionsFrom(new Dictionary<string, string?> { ["CONTACT_EMAIL_ADDRESS"] = " moderation@example.test " }).ContactEmailAddress);
    }

    [Fact]
    public void VapidKeys_AreStrippedOfTheNewlinesSecretManagerAdds()
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["VAPID_PUBLIC_KEY"] = "BPubliqueAbc-_123\n",
            ["VAPID_PRIVATE_KEY"] = "\r\nPriveeXyz-_456 ",
            ["VAPID_SUBJECT"] = "  mailto:contact@movie-picker.fr  "
        });

        Assert.Equal("BPubliqueAbc-_123", options.VapidPublicKey);
        Assert.Equal("PriveeXyz-_456", options.VapidPrivateKey);
        Assert.Equal("mailto:contact@movie-picker.fr", options.VapidSubject);
    }

    [Fact]
    public void VapidKeys_AbsentKeepTheirDefaults()
    {
        var options = OptionsFrom([]);

        Assert.Null(options.VapidPublicKey);
        Assert.Null(options.VapidPrivateKey);
        Assert.Equal("mailto:noreply@movie-picker.fr", options.VapidSubject);
    }

    [Fact]
    public void EmailOptions_AreNormalisedAndBlankValuesKeepTheDefaults()
    {
        var configured = OptionsFrom(new Dictionary<string, string?>
        {
            ["EMAIL_PROVIDER"] = "  RESEND  ",
            ["EMAIL_FROM_ADDRESS"] = "  bonjour@movie-picker.fr ",
            ["EMAIL_FROM_NAME"] = " Movie Picker Bot ",
            ["RESEND_API_KEY"] = "re_123",
            ["RESEND_API_BASE_URL"] = " https://api.resend.com/ "
        });

        Assert.Equal("resend", configured.EmailProvider);
        Assert.Equal("bonjour@movie-picker.fr", configured.EmailFromAddress);
        Assert.Equal("Movie Picker Bot", configured.EmailFromName);
        Assert.Equal("re_123", configured.ResendApiKey);
        Assert.Equal("https://api.resend.com", configured.ResendApiBaseUrl);

        var blank = OptionsFrom(new Dictionary<string, string?>
        {
            ["EMAIL_PROVIDER"] = "  ",
            ["EMAIL_FROM_ADDRESS"] = "  ",
            ["RESEND_API_KEY"] = "   "
        });

        Assert.Equal("log", blank.EmailProvider);
        Assert.Equal("noreply@movie-picker.fr", blank.EmailFromAddress);
        Assert.Null(blank.ResendApiKey);
    }

    [Fact]
    public void GitHubOptions_BlankValuesKeepTheDefaults()
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["GITHUB_TOKEN"] = "   ",
            ["GITHUB_REPO_OWNER"] = "  ",
            ["GITHUB_REPO_NAME"] = "  "
        });

        Assert.Null(options.GitHubToken);
        Assert.Equal("Affy657", options.GitHubRepoOwner);
        Assert.Equal("Movie-Picker", options.GitHubRepoName);
    }

    [Fact]
    public void DoesTheDogDieApiKey_IsTrimmedAndBlankMeansNone()
    {
        Assert.Equal(
            "ddd_key",
            OptionsFrom(new Dictionary<string, string?> { ["DOES_THE_DOG_DIE_API_KEY"] = " ddd_key " }).DoesTheDogDieApiKey);
        Assert.Null(OptionsFrom(new Dictionary<string, string?> { ["DOES_THE_DOG_DIE_API_KEY"] = "  " }).DoesTheDogDieApiKey);
    }

    [Fact]
    public void MongoUri_IsCarriedIntoTheOptions()
    {
        const string otherUri = "mongodb://localhost:27017/moviepicker_other";

        Assert.Equal(UnitTestMongoUri, OptionsFrom([]).MongoDbUri);
        Assert.Equal(
            otherUri,
            OptionsFrom(new Dictionary<string, string?> { ["MONGODB_URI"] = otherUri }).MongoDbUri);
    }

    [Fact]
    public void EveryRegistrationResolvesWithoutReachingMongo()
    {
        var services = Wire([]);
        services.AddSingleton<IHostEnvironment>(new FakeEnv());
        using var provider = services.BuildServiceProvider(new ServiceProviderOptions
        {
            ValidateOnBuild = false,
            ValidateScopes = true
        });
        using var scope = provider.CreateScope();

        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IEventRepository>());
        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IUnitOfWork>());
        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IPasswordHasher>());
        Assert.NotNull(scope.ServiceProvider.GetRequiredService<ISchedulerCallerAuthenticator>());
        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IGoogleOidcSchedulerTokenValidator>());
        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IPushNotificationSender>());
        Assert.NotNull(scope.ServiceProvider.GetRequiredService<IPosterImageStore>());
    }

    [Fact]
    public void EveryRepositoryPortIsServedByItsMongoAdapterForTheRequest()
    {
        var services = Wire([]);
        var ports = typeof(IEventRepository).Assembly.GetTypes()
            .Where(type => type.IsInterface && type.Name.EndsWith("Repository", StringComparison.Ordinal))
            .Where(type => type.Namespace?.StartsWith(typeof(IEventRepository).Namespace!, StringComparison.Ordinal) == true)
            .ToList();
        var leafPorts = ports.Where(port => !ports.Any(other => other != port && port.IsAssignableFrom(other))).ToList();

        Assert.NotEmpty(leafPorts);
        Assert.All(leafPorts, port =>
        {
            var registration = Assert.Single(services, descriptor => descriptor.ServiceType == port);
            Assert.Equal(ServiceLifetime.Scoped, registration.Lifetime);
            Assert.Equal("Mongo" + port.Name[1..], registration.ImplementationType?.Name);
        });
    }

    [Fact]
    public void WebPush_SendsThroughANamedPooledHttpClient()
    {
        using var provider = Wire([]).BuildServiceProvider();

        var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient(WebPushSender.HttpClientName);

        Assert.Equal(TimeSpan.FromSeconds(16), client.Timeout);
    }

    [Fact]
    public void DoesTheDogDie_CallsTheConfiguredSiteWithAShortTimeout()
    {
        using var provider = Wire([]).BuildServiceProvider();

        var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(ITriggerWarningSource));

        Assert.Equal(new Uri("https://www.doesthedogdie.com/"), client.BaseAddress);
        Assert.Equal(TimeSpan.FromSeconds(6), client.Timeout);
    }

    [Fact]
    public void WebPush_NeverFollowsARedirect()
    {
        using var provider = Wire([]).BuildServiceProvider();

        HttpMessageHandler handler = provider.GetRequiredService<IHttpMessageHandlerFactory>().CreateHandler(WebPushSender.HttpClientName);
        while (handler is DelegatingHandler delegating)
            handler = delegating.InnerHandler!;

        Assert.False(Assert.IsType<SocketsHttpHandler>(handler).AllowAutoRedirect);
    }

    [Theory]
    [InlineData(nameof(TmdbMovieSearch))]
    [InlineData(PosterFetchHttp.ClientName)]
    public void TmdbClients_KeepTheirConnectionsOpenBetweenBursts(string clientName)
    {
        var handler = PrimaryHandlerOf(clientName);

        var sockets = Assert.IsType<SocketsHttpHandler>(handler);
        Assert.Equal(TimeSpan.FromMinutes(10), sockets.PooledConnectionLifetime);
        Assert.Equal(TimeSpan.FromMinutes(5), sockets.PooledConnectionIdleTimeout);
    }

    [Theory]
    [InlineData(nameof(TmdbMovieSearch))]
    [InlineData(PosterFetchHttp.ClientName)]
    public void TmdbClients_AskForHttp2AndAcceptAnOlderVersion(string clientName)
    {
        using var provider = Wire([]).BuildServiceProvider();

        var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient(clientName);

        Assert.Equal(System.Net.HttpVersion.Version20, client.DefaultRequestVersion);
        Assert.Equal(HttpVersionPolicy.RequestVersionOrLower, client.DefaultVersionPolicy);
    }

    [Fact]
    public void TmdbClient_StillAcceptsCompressedAnswers()
    {
        var handler = PrimaryHandlerOf(nameof(TmdbMovieSearch));

        Assert.Equal(
            System.Net.DecompressionMethods.GZip | System.Net.DecompressionMethods.Deflate | System.Net.DecompressionMethods.Brotli,
            Assert.IsType<SocketsHttpHandler>(handler).AutomaticDecompression);
    }

    [Fact]
    public void PosterClient_StillNeverFollowsARedirect()
    {
        var handler = PrimaryHandlerOf(PosterFetchHttp.ClientName);

        Assert.False(Assert.IsType<SocketsHttpHandler>(handler).AllowAutoRedirect);
    }

    [Fact]
    public void ReadinessProbe_IsCached()
    {
        using var provider = Wire([]).BuildServiceProvider();

        Assert.IsType<CachedDatabaseHealthProbe>(provider.GetRequiredService<IDatabaseHealthProbe>());
    }

    [Fact]
    public void TmdbClient_CarriesTheAuthenticationHandler()
    {
        var services = Wire([]);

        Assert.Contains(services, d => d.ServiceType == typeof(TmdbAuthenticationHandler));
    }

    [Fact]
    public void TmdbReadAccessToken_IsTrimmedAndBlankReadsAsAbsent()
    {
        Assert.Null(OptionsFrom(new Dictionary<string, string?> { ["TMDB_READ_ACCESS_TOKEN"] = "   " }).TmdbReadAccessToken);
        Assert.Equal(
            "v4-token",
            OptionsFrom(new Dictionary<string, string?> { ["TMDB_READ_ACCESS_TOKEN"] = " v4-token " }).TmdbReadAccessToken);
    }

    [Theory]
    [InlineData(null, null, false)]
    [InlineData("v3-key", null, true)]
    [InlineData(null, "v4-token", true)]
    [InlineData("v3-key", "v4-token", true)]
    public void HasTmdbCredentials_AcceptsEitherCredential(string? apiKey, string? readAccessToken, bool expected)
    {
        var options = OptionsFrom(new Dictionary<string, string?>
        {
            ["TMDB_API_KEY"] = apiKey,
            ["TMDB_READ_ACCESS_TOKEN"] = readAccessToken
        });

        Assert.Equal(expected, options.HasTmdbCredentials);
    }
}
