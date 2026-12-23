using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Security;

namespace MoviePicker.Api.Infrastructure;

internal static class MoviePickerOptionsBinding
{
    public static void Bind(MoviePickerOptions opts, IConfiguration cfg)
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

        opts.LetterboxdImportQueue = LetterboxdImportQueueOf(cfg);
        opts.InProcessRemindersEnabled = IsInProcessRemindersEnabled(cfg);
        opts.AdminUserIds = ConfiguredAdminDirectory.ParseIds(cfg["ADMIN_USER_IDS"]);

        ConfigureGitHubOptions(opts, cfg);

        var doesTheDogDieApiKey = cfg["DOES_THE_DOG_DIE_API_KEY"];
        opts.DoesTheDogDieApiKey = string.IsNullOrWhiteSpace(doesTheDogDieApiKey) ? null : doesTheDogDieApiKey.Trim();

        var movieOfTheNightApiKey = cfg["MOVIE_OF_THE_NIGHT_API_KEY"];
        opts.MovieOfTheNightApiKey = string.IsNullOrWhiteSpace(movieOfTheNightApiKey) ? null : movieOfTheNightApiKey.Trim();
    }

    public static string? LetterboxdImportQueueOf(IConfiguration cfg)
    {
        var queue = cfg["LETTERBOXD_IMPORT_QUEUE"];
        return string.IsNullOrWhiteSpace(queue) ? null : queue.Trim().Trim('/');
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
        opts.PosterCacheEnabled = IsPosterCacheEnabled(cfg);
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

    public static bool IsInProcessRemindersEnabled(IConfiguration cfg) =>
        ConfigurationFlags.IsEnabled(cfg["IN_PROCESS_REMINDERS_ENABLED"], defaultValue: false);

    public static bool IsPosterCacheEnabled(IConfiguration configuration) =>
        ConfigurationFlags.IsEnabled(configuration["POSTER_CACHE_ENABLED"], defaultValue: true);

    private static string StripNonBase64Url(string s) =>
        new(s.Where(c => c is (>= 'A' and <= 'Z') or (>= 'a' and <= 'z') or (>= '0' and <= '9') or '-' or '_').ToArray());
}
