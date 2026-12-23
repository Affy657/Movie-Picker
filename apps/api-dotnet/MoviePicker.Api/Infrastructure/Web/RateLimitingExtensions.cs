using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using MoviePicker.Api.Application.UseCases.GetMovieShowcase;
using MoviePicker.Api.Application.UseCases.MovieShare;

namespace MoviePicker.Api.Infrastructure.Web;

public static class RateLimitingExtensions
{
    public const string CreateEventPolicy = "create-event";
    public const string JoinEventPolicy = "join-event";
    public const string GuestJoinPolicy = "guest-join";
    public const string GuestJoinHourlyPolicy = "guest-join-hourly";
    public const string SearchMoviesPolicy = "search-movies";
    public const string MovieDetailsPolicy = "movie-details";
    public const string MovieShowcasePolicy = "movie-showcase";
    public const string MovieShowcaseFreeKeyHourlyPolicy = "movie-showcase-free-key-hourly";
    public const string AuthRegisterPolicy = "auth-register";
    public const string AuthRegisterHourlyPolicy = "auth-register-hourly";
    public const string AuthLoginPolicy = "auth-login";
    public const string AuthPasswordResetRequestPolicy = "auth-password-reset-request";
    public const string AuthPasswordResetConfirmPolicy = "auth-password-reset-confirm";
    public const string AuthEmailVerificationRequestPolicy = "auth-email-verification-request";
    public const string AuthEmailVerificationConfirmPolicy = "auth-email-verification-confirm";
    public const string AuthChangePasswordPolicy = "auth-change-password";
    public const string AuthPatchProfilePolicy = "auth-patch-profile";
    public const string AuthExportDataPolicy = "auth-export-data";
    public const string AuthDeleteAccountPolicy = "auth-delete-account";
    public const string PatchEventConfigPolicy = "patch-event-config";
    public const string VoteMutationPolicy = "vote-mutation";
    public const string SeenMarksMutationPolicy = "seen-marks-mutation";
    public const string ReactionMutationPolicy = "reaction-mutation";
    public const string NoteMutationPolicy = "note-mutation";
    public const string RatingMutationPolicy = "rating-mutation";
    public const string RemoveParticipantPolicy = "remove-participant";
    public const string DeleteEventPolicy = "delete-event";
    public const string PostersPolicy = "posters-get";
    public const string PublicProfilePolicy = "public-profile";
    public const string SearchUsersPolicy = "search-users";
    public const string GlobalSearchPolicy = "global-search";
    public const string FollowMutationPolicy = "follow-mutation";
    public const string InviteUserPolicy = "invite-user";
    public const string WatchlistReadPolicy = "watchlist-read";
    public const string WatchlistMutationPolicy = "watchlist-mutation";
    public const string MovieListReadPolicy = "movie-list-read";
    public const string MovieListMutationPolicy = "movie-list-mutation";
    public const string MovieListJoinPolicy = "movie-list-join";
    public const string FriendGroupReadPolicy = "friend-group-read";
    public const string FriendGroupMutationPolicy = "friend-group-mutation";
    public const string FriendGroupJoinPolicy = "friend-group-join";
    public const string SavedListReadPolicy = "saved-list-read";
    public const string SavedListMutationPolicy = "saved-list-mutation";
    public const string WatchedReadPolicy = "watched-read";
    public const string WatchedMutationPolicy = "watched-mutation";
    public const string PopcornScorePolicy = "popcorn-score";
    public const string LetterboxdImportPolicy = "letterboxd-import";
    public const string LetterboxdExportImportPolicy = "letterboxd-export-import";
    public const string LetterboxdImportProgressPolicy = "letterboxd-import-progress";
    public const string LetterboxdImportStepPolicy = "letterboxd-import-step";
    public const string KofiWebhookPolicy = "kofi-webhook";
    public const string IdeaSuggestionPolicy = "idea-suggestion";
    public const string IdeaSuggestionAddressPolicy = "idea-suggestion-address";
    public const string SchedulerPolicy = "scheduler";
    public const string HostActionPolicy = "host-action";
    public const string MovieMutationPolicy = "movie-mutation";
    public const string NotificationMutationPolicy = "notification-mutation";
    public const string AuthLogoutPolicy = "auth-logout";
    public const string HealthReadyPolicy = "health-ready";
    public const string ServiceStatusHistoryPolicy = "service-status-history";
    public const string EventViewPollPolicy = "event-view-poll";
    public const string EventStreamPolicy = "event-stream";
    public const string EventPresencePolicy = "event-presence";
    public const string RecapDocumentPolicy = "recap-document";
    public const string InvitationDocumentPolicy = "invitation-document";
    public const string MovieDocumentPolicy = "movie-document";
    public const string MovieDocumentCeilingPolicy = "movie-document-ceiling";
    public const string ProfileDocumentPolicy = "profile-document";
    public const string ProfileDocumentCeilingPolicy = "profile-document-ceiling";
    public const string NightRecapPolicy = "night-recap";
    public const string YearReviewPolicy = "year-review";
    public const string YearReviewDocumentPolicy = "year-review-document";
    public const string AvatarPhotoUploadPolicy = "avatar-photo-upload";
    public const string AvatarPhotosPolicy = "avatar-photos-get";
    public const string BannerPhotoUploadPolicy = "banner-photo-upload";
    public const string BannerPhotosPolicy = "banner-photos-get";
    public const string ProfilePhotoReportPolicy = "profile-photo-report";
    public const string UsageCountPolicy = "usage-count";
    public const string CspReportPolicy = "csp-report";
    public const string CspReportCeilingPolicy = "csp-report-ceiling";
    public const string AssistantOAuthPolicy = "assistant-oauth";
    public const string AssistantMcpPolicy = "assistant-mcp";
    public const string AdminReadPolicy = "admin-read";
    public const string AdminWritePolicy = "admin-write";

    private const string ProxiedPartition = "proxied";
    private const string EndpointPartition = "endpoint";
    private const string FreeKeyPartitionPrefix = "free-key:";
    private const string CombinationPartitionPrefix = "combination:";

    public const int MovieShowcaseFreeKeyPermitLimit = 30;

    public const int MovieShowcaseCombinationPermitLimit = 90;

    public const int GlobalPermitLimitPerMinute = 900;

    public const int AddressCeilingPerMinute = 1_800;

    private static readonly PolicySpec[] Policies =
    [
        new(CreateEventPolicy, 20, 1),
        new(JoinEventPolicy, 60, 1),
        new(GuestJoinPolicy, 10, 1, QuotaScope.Address),
        new(GuestJoinHourlyPolicy, 30, 60, QuotaScope.Address),
        new(SearchMoviesPolicy, 40, 1),
        new(MovieDetailsPolicy, 120, 1),
        new(MovieShowcasePolicy, 240, 1),
        new(MovieShowcaseFreeKeyHourlyPolicy, 300, 60, QuotaScope.Address),
        new(AuthRegisterPolicy, 10, 1, QuotaScope.Address),
        new(AuthRegisterHourlyPolicy, 20, 60, QuotaScope.Address),
        new(AuthLoginPolicy, 30, 1, QuotaScope.Address),
        new(AuthPasswordResetRequestPolicy, 5, 1, QuotaScope.Address),
        new(AuthPasswordResetConfirmPolicy, 30, 1, QuotaScope.Address),
        new(AuthEmailVerificationRequestPolicy, 5, 1),
        new(AuthEmailVerificationConfirmPolicy, 30, 1, QuotaScope.Address),
        new(AuthChangePasswordPolicy, 10, 1),
        new(AuthPatchProfilePolicy, 60, 1),
        new(AuthExportDataPolicy, 5, 1),
        new(AuthDeleteAccountPolicy, 5, 1),
        new(PatchEventConfigPolicy, 40, 1),
        new(VoteMutationPolicy, 120, 1),
        new(SeenMarksMutationPolicy, 120, 1),
        new(ReactionMutationPolicy, 120, 1),
        new(NoteMutationPolicy, 60, 1),
        new(RemoveParticipantPolicy, 40, 1),
        new(DeleteEventPolicy, 10, 1),
        new(PostersPolicy, 3_000, 1, QuotaScope.Address),
        new(PublicProfilePolicy, 120, 1),
        new(SearchUsersPolicy, 40, 1),
        new(GlobalSearchPolicy, 40, 1),
        new(FollowMutationPolicy, 60, 1),
        new(InviteUserPolicy, 60, 1),
        new(WatchlistReadPolicy, 120, 1),
        new(WatchlistMutationPolicy, 60, 1),
        new(MovieListReadPolicy, 120, 1),
        new(MovieListMutationPolicy, 60, 1),
        new(MovieListJoinPolicy, 30, 1),
        new(FriendGroupReadPolicy, 120, 1),
        new(FriendGroupMutationPolicy, 60, 1),
        new(FriendGroupJoinPolicy, 30, 1),
        new(SavedListReadPolicy, 120, 1),
        new(SavedListMutationPolicy, 60, 1),
        new(WatchedReadPolicy, 120, 1),
        new(WatchedMutationPolicy, 60, 1),
        new(PopcornScorePolicy, 30, 1),
        new(LetterboxdImportPolicy, 10, 1),
        new(LetterboxdExportImportPolicy, 60, 1),
        new(LetterboxdImportProgressPolicy, 120, 1),
        new(LetterboxdImportStepPolicy, 600, 1, QuotaScope.Address),
        new(KofiWebhookPolicy, 20, 1, QuotaScope.Address),
        new(IdeaSuggestionPolicy, 10, 60),
        new(IdeaSuggestionAddressPolicy, 20, 60, QuotaScope.Address),
        new(SchedulerPolicy, 10, 1, QuotaScope.Address),
        new(HostActionPolicy, 60, 1),
        new(MovieMutationPolicy, 60, 1),
        new(NotificationMutationPolicy, 60, 1),
        new(AuthLogoutPolicy, 30, 1),
        new(HealthReadyPolicy, 30, 1, QuotaScope.Address),
        new(ServiceStatusHistoryPolicy, 30, 1, QuotaScope.Address),
        new(EventViewPollPolicy, 600, 1),
        new(EventStreamPolicy, 60, 1),
        new(EventPresencePolicy, 60, 1),
        new(RatingMutationPolicy, 60, 1),
        new(RecapDocumentPolicy, 120, 1, QuotaScope.Slug),
        new(InvitationDocumentPolicy, 120, 1, QuotaScope.Slug),
        new(MovieDocumentPolicy, 120, 1, QuotaScope.Slug),
        new(MovieDocumentCeilingPolicy, 600, 1, QuotaScope.Endpoint),
        new(ProfileDocumentPolicy, 120, 1, QuotaScope.Slug),
        new(ProfileDocumentCeilingPolicy, 600, 1, QuotaScope.Endpoint),
        new(NightRecapPolicy, 60, 1),
        new(YearReviewPolicy, 60, 1),
        new(YearReviewDocumentPolicy, 120, 1, QuotaScope.Slug),
        new(AvatarPhotoUploadPolicy, 10, 60),
        new(AvatarPhotosPolicy, 300, 1),
        new(BannerPhotoUploadPolicy, 10, 60),
        new(BannerPhotosPolicy, 300, 1),
        new(ProfilePhotoReportPolicy, 5, 60),
        new(UsageCountPolicy, 60, 1, QuotaScope.Address),
        new(CspReportPolicy, 30, 1, QuotaScope.Address),
        new(CspReportCeilingPolicy, 600, 1, QuotaScope.Endpoint),
        new(AssistantOAuthPolicy, 120, 1, QuotaScope.Address),
        new(AssistantMcpPolicy, 120, 1),
        new(AdminReadPolicy, 60, 1),
        new(AdminWritePolicy, 30, 1)
    ];

    public static IServiceCollection AddMoviePickerRateLimiter(
        this IServiceCollection services,
        IHostEnvironment environment)
    {
        var isDevelopment = environment.IsDevelopment();
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = WriteRejectedAsync;
            if (!isDevelopment)
                options.GlobalLimiter = CreateGlobalLimiter();
            foreach (var spec in Policies)
            {
                var captured = spec;
                if (isDevelopment)
                    options.AddPolicy(captured.Name, _ => RateLimitPartition.GetNoLimiter("dev"));
                else
                    options.AddPolicy(captured.Name, ctx => CreatePartition(ctx, captured));
            }
        });

        return services;
    }

    internal static async ValueTask WriteRejectedAsync(
        OnRejectedContext context,
        CancellationToken cancellationToken)
    {
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            var seconds = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds));
            context.HttpContext.Response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
        }

        context.HttpContext.Response.ContentType = "application/json";
        var json = GenericApiErrors.Json(context.HttpContext, StatusCodes.Status429TooManyRequests);
        await context.HttpContext.Response.WriteAsync(json, cancellationToken);
    }

    internal static PolicySpec? FindPolicy(string name)
    {
        foreach (var spec in Policies)
        {
            if (string.Equals(spec.Name, name, StringComparison.Ordinal))
                return spec;
        }
        return null;
    }

    internal static string PartitionKeyFor(HttpContext httpContext) => UserOrIpPartitionKey.Get(httpContext);

    internal static string PartitionKeyFor(HttpContext httpContext, PolicySpec spec) => spec.Scope switch
    {
        QuotaScope.Address => AddressPartitionKey(httpContext),
        QuotaScope.Slug when !FirebaseHostingRelay.HidesTheClientOf(httpContext) => AddressPartitionKey(httpContext),
        QuotaScope.Slug when spec.Name == MovieDocumentPolicy => RouteMoviePartitionKey.Get(httpContext),
        QuotaScope.Slug => RouteSlugPartitionKey.Get(httpContext) ?? AddressPartitionKey(httpContext),
        QuotaScope.Endpoint => EndpointPartition,
        _ => PartitionKeyFor(httpContext)
    };

    private static string AddressPartitionKey(HttpContext httpContext) => $"ip:{ClientIpPartitionKey.Get(httpContext)}";

    internal static PartitionedRateLimiter<HttpContext> CreateGlobalLimiter() =>
        PartitionedRateLimiter.CreateChained(
            PartitionedRateLimiter.Create<HttpContext, string>(CreateAddressCeilingPartition),
            PartitionedRateLimiter.Create<HttpContext, string>(CreateGlobalPartition));

    internal static RateLimitPartition<string> CreateAddressCeilingPartition(HttpContext httpContext)
    {
        if (IsPoster(httpContext))
            return RateLimitPartition.GetNoLimiter(PostersPolicy);
        return IsRelayedForAnUnknownClient(httpContext)
            ? RateLimitPartition.GetNoLimiter(ProxiedPartition)
            : BuildFixedWindow(AddressPartitionKey(httpContext), AddressCeilingPerMinute, 1);
    }

    internal static RateLimitPartition<string> CreateGlobalPartition(HttpContext httpContext)
    {
        if (IsPolledEventView(httpContext))
            return RateLimitPartition.GetNoLimiter(EventViewPollPolicy);
        if (IsPoster(httpContext))
            return RateLimitPartition.GetNoLimiter(PostersPolicy);
        return IsRelayedForAnUnknownClient(httpContext)
            ? RateLimitPartition.GetNoLimiter(ProxiedPartition)
            : BuildFixedWindow(PartitionKeyFor(httpContext), GlobalPermitLimitPerMinute, 1);
    }

    private static string? PolicyNameOf(HttpContext httpContext) =>
        httpContext.GetEndpoint()?.Metadata.GetMetadata<EnableRateLimitingAttribute>()?.PolicyName;

    private static bool IsPolledEventView(HttpContext httpContext) => PolicyNameOf(httpContext) == EventViewPollPolicy;

    private static bool IsPoster(HttpContext httpContext) => PolicyNameOf(httpContext) == PostersPolicy;

    internal static bool IsShareDocument(HttpContext httpContext) =>
        PolicyNameOf(httpContext) is { } policyName && FindPolicy(policyName) is { Scope: QuotaScope.Slug };

    private static bool IsRelayedForAnUnknownClient(HttpContext httpContext) =>
        IsShareDocument(httpContext) && FirebaseHostingRelay.HidesTheClientOf(httpContext);

    internal static RateLimitPartition<string> CreatePartition(HttpContext httpContext, PolicySpec spec)
    {
        var key = PartitionKeyFor(httpContext, spec);
        if (spec.Name != MovieShowcasePolicy)
            return BuildFixedWindow(key, spec.PermitLimit, spec.WindowMinutes);
        if (ShowcaseFreeKey.IsRequestedBy(httpContext.Request))
            return BuildFixedWindow(FreeKeyPartitionPrefix + key, MovieShowcaseFreeKeyPermitLimit, spec.WindowMinutes);
        return ShowcaseFreeKey.CombinesDiscoveryFilters(httpContext.Request)
            ? BuildFixedWindow(CombinationPartitionPrefix + key, MovieShowcaseCombinationPermitLimit, spec.WindowMinutes)
            : BuildFixedWindow(key, spec.PermitLimit, spec.WindowMinutes);
    }

    internal static RateLimitPartition<string> BuildFixedWindow(string key, int permitLimit, int windowMinutes) =>
        RateLimitPartition.GetFixedWindowLimiter(
            key,
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = TimeSpan.FromMinutes(windowMinutes),
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 0,
                AutoReplenishment = true
            });

    internal enum QuotaScope
    {
        Account,
        Address,
        Slug,
        Endpoint
    }

    internal readonly record struct PolicySpec(string Name, int PermitLimit, int WindowMinutes, QuotaScope Scope = QuotaScope.Account);

}

internal static class ShowcaseFreeKey
{
    internal static bool IsRequestedBy(HttpRequest request)
    {
        var section = request.Query["section"].FirstOrDefault()?.Trim().ToLowerInvariant();
        if (section is MovieShowcaseSections.Recommendations or MovieShowcaseSections.Director)
            return true;

        if (section == MovieShowcaseSections.Collection)
            return IsOffCatalogCollection(request.Query["collectionId"].FirstOrDefault());

        var takesGenres = string.IsNullOrEmpty(section)
            || section is MovieShowcaseSections.Trending
            || (section == MovieShowcaseSections.Discover && !HasValue(request, "theme"));
        return takesGenres && request.Query["genreIds"].FirstOrDefault()?.Contains(',') == true;
    }

    internal static bool CombinesDiscoveryFilters(HttpRequest request)
    {
        if (request.Query["section"].FirstOrDefault()?.Trim().ToLowerInvariant() != MovieShowcaseSections.Discover)
            return false;
        bool[] dimensions =
        [
            HasValue(request, "theme") || HasValue(request, "genreIds"),
            HasValue(request, "provider"),
            HasValue(request, "decade"),
            string.Equals(request.Query["recent"].FirstOrDefault(), "true", StringComparison.OrdinalIgnoreCase),
        ];
        return dimensions.Count(present => present) >= 2;
    }

    private static bool HasValue(HttpRequest request, string name) =>
        !string.IsNullOrWhiteSpace(request.Query[name].FirstOrDefault());

    private static bool IsOffCatalogCollection(string? collectionId) =>
        !(int.TryParse(collectionId, NumberStyles.None, CultureInfo.InvariantCulture, out var id)
            && MovieShowcaseCatalog.IsCatalogCollection(id));
}

internal static class ClientIpPartitionKey
{
    private const int Ipv6NetworkPrefixBytes = 8;
    private static readonly PathString ApiVersionPrefix = new("/" + ApiRoutePrefix.V1);
    private static readonly PathString SignInRoutesPrefix = new("/" + ApiRoutePrefix.V1 + "/auth");

    internal static string Get(HttpContext httpContext)
    {
        var relayedClient = RateLimitingExtensions.IsShareDocument(httpContext) || IsApiRouteTheSiteRelays(httpContext.Request)
            ? FirebaseHostingRelay.ClientOf(httpContext)
            : null;
        var ip = relayedClient ?? httpContext.Connection.RemoteIpAddress;
        if (ip is null)
            return "unknown";
        if (ip.IsIPv4MappedToIPv6)
            return ip.MapToIPv4().ToString();
        return ip.AddressFamily == AddressFamily.InterNetworkV6 ? Ipv6NetworkOf(ip) : ip.ToString();
    }

    private static bool IsApiRouteTheSiteRelays(HttpRequest request) =>
        request.Path.StartsWithSegments(ApiVersionPrefix, StringComparison.OrdinalIgnoreCase)
        && !request.Path.StartsWithSegments(SignInRoutesPrefix, StringComparison.OrdinalIgnoreCase);

    private static string Ipv6NetworkOf(IPAddress address)
    {
        var bytes = address.GetAddressBytes();
        Array.Clear(bytes, Ipv6NetworkPrefixBytes, bytes.Length - Ipv6NetworkPrefixBytes);
        return $"{new IPAddress(bytes)}/{Ipv6NetworkPrefixBytes * 8}";
    }
}

internal static class RouteSlugPartitionKey
{
    internal static string? Get(HttpContext httpContext)
    {
        var slug = httpContext.Request.RouteValues["slug"]?.ToString();
        return string.IsNullOrWhiteSpace(slug) ? null : $"slug:{slug}";
    }
}

internal static class RouteMoviePartitionKey
{
    internal static string Get(HttpContext httpContext) =>
        MovieSlug.TmdbIdOf(httpContext.Request.RouteValues["slug"]?.ToString()) is int tmdbId
            ? $"movie:{tmdbId.ToString(CultureInfo.InvariantCulture)}"
            : "movie:invalid";
}

internal static class UserOrIpPartitionKey
{
    internal static string Get(HttpContext httpContext)
    {
        var userId = httpContext.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return string.IsNullOrEmpty(userId)
            ? $"ip:{ClientIpPartitionKey.Get(httpContext)}"
            : $"user:{userId}";
    }
}
