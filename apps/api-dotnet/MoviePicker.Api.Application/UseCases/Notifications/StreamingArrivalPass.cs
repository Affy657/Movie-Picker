using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Notifications;

public interface IStreamingArrivalPass
{
    Task<StreamingArrivalResult> RunAsync(CancellationToken ct = default);
}

public sealed record StreamingArrivalResult(int Checked, int Arrivals, int Notified);

public sealed class StreamingArrivalPass : IStreamingArrivalPass
{
    public const int BatchSize = 150;
    public const int FirstParisHour = 9;
    public const int LastParisHourExclusive = 21;

    private const string SubscriptionOffer = "flatrate";
    private const string AdSupportedTierMark = "with Ads";

    private static readonly TimeSpan RecheckAfter = TimeSpan.FromHours(20);
    private static readonly StreamingArrivalResult Nothing = new(0, 0, 0);

    private readonly IFriendGroupRepository _groups;
    private readonly GroupWatchlistReader _groupWatchlists;
    private readonly IWatchlistRepository _watchlists;
    private readonly IStreamingTitleRepository _titles;
    private readonly ITmdbMovieSearch _tmdb;
    private readonly IUserRepository _users;
    private readonly IPushSubscriptionRepository _subscriptions;
    private readonly ReminderDelivery _delivery;
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;
    private readonly ILogger<StreamingArrivalPass> _logger;

    public StreamingArrivalPass(
        IFriendGroupRepository groups,
        GroupWatchlistReader groupWatchlists,
        IWatchlistRepository watchlists,
        IStreamingTitleRepository titles,
        ITmdbMovieSearch tmdb,
        IUserRepository users,
        IPushSubscriptionRepository subscriptions,
        IPushNotificationSender sender,
        IUserNotificationRepository notifications,
        INotificationDedupRepository dedup,
        IOptions<MoviePickerOptions> options,
        TimeProvider clock,
        ILogger<StreamingArrivalPass> logger)
    {
        _groups = groups;
        _groupWatchlists = groupWatchlists;
        _watchlists = watchlists;
        _titles = titles;
        _tmdb = tmdb;
        _users = users;
        _subscriptions = subscriptions;
        _delivery = new ReminderDelivery(dedup, notifications, sender);
        _options = options.Value;
        _clock = clock;
        _logger = logger;
    }

    public static bool IsDaytimeInParis(DateTimeOffset now)
    {
        var paris = TimeZoneInfo.ConvertTime(now, EventSchedule.ParisTimeZone);
        return paris.Hour >= FirstParisHour && paris.Hour < LastParisHourExclusive;
    }

    public async Task<StreamingArrivalResult> RunAsync(CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        if (!_options.HasTmdbCredentials || !IsDaytimeInParis(now))
            return Nothing;

        var groups = await _groups.ListWithWatchlistAsync(ct);
        var tracked = TrackedTitles(groups, await _watchlists.ListTrackedTitlesAsync(ct));
        if (tracked.Count == 0)
            return Nothing;

        var known = (await _titles.ListAsync([.. tracked.Keys], ct))
            .ToDictionary(title => new MovieListTitle(title.TmdbId, title.MediaType));
        var due = DueTitles(tracked.Keys, known, now);
        if (due.Count == 0)
            return Nothing;

        var region = WatchRegion.Of(_options.TmdbWatchProvidersRegion);
        var offers = await _tmdb.RefreshEnrichmentsAsync(
            [.. due.Select(title => (title.TmdbId, title.MediaType))], region, CatalogLanguage.French, ct);

        var arrivals = new List<StreamingArrival>();
        var checkedTitles = new List<StreamingTitle>();
        foreach (var title in due)
        {
            if (!offers.TryGetValue((title.TmdbId, title.MediaType), out var enrichment) || enrichment is null)
                continue;

            var before = known.GetValueOrDefault(title);
            var streamable = Streamable(enrichment.WatchProviders);
            checkedTitles.Add(Seen(title, streamable, before, now));
            var newcomers = Newcomers(streamable, before);
            if (newcomers.Count > 0)
                arrivals.Add(new StreamingArrival(title, tracked[title], [.. newcomers.Select(offer => new StreamingProvider(offer.ProviderName, offer.LogoUrl))]));
        }

        if (checkedTitles.Count > 0)
            await _titles.SaveAllAsync(checkedTitles, ct);

        var notified = 0;
        foreach (var arrival in arrivals)
            notified += await AnnounceAsync(arrival, groups, now, ct);

        if (arrivals.Count > 0)
            _logger.LogInformation("Streaming arrivals: {Arrivals} title(s), {Notified} notification(s)", arrivals.Count, notified);
        return new StreamingArrivalResult(checkedTitles.Count, arrivals.Count, notified);
    }

    private static List<MovieListTitle> DueTitles(
        IEnumerable<MovieListTitle> tracked,
        Dictionary<MovieListTitle, StreamingTitle> known,
        DateTimeOffset now) =>
        tracked
            .Where(title => !known.TryGetValue(title, out var seen) || seen.CheckedAt <= now - RecheckAfter)
            .OrderBy(title => known.TryGetValue(title, out var seen) ? seen.CheckedAt : DateTimeOffset.MinValue)
            .Take(BatchSize)
            .ToList();

    private static StreamingTitle Seen(
        MovieListTitle title,
        List<TmdbWatchProviderOffer> streamable,
        StreamingTitle? before,
        DateTimeOffset now) => new()
        {
            TmdbId = title.TmdbId,
            MediaType = title.MediaType,
            KnownProviderIds = [.. (before?.KnownProviderIds ?? []).Union(streamable.Select(offer => offer.ProviderId))],
            CheckedAt = now
        };

    private static List<TmdbWatchProviderOffer> Newcomers(List<TmdbWatchProviderOffer> streamable, StreamingTitle? before) =>
        before is null ? [] : streamable.Where(offer => !before.KnownProviderIds.Contains(offer.ProviderId)).ToList();

    private static Dictionary<MovieListTitle, string> TrackedTitles(
        IReadOnlyList<FriendGroup> groups,
        IReadOnlyList<TrackedTitle> personal)
    {
        var tracked = new Dictionary<MovieListTitle, string>();
        foreach (var item in groups.SelectMany(group => group.Watchlist))
            tracked.TryAdd(new MovieListTitle(item.TmdbId, item.MediaType), item.Title);
        foreach (var title in personal)
            tracked.TryAdd(title.Key, title.Title);
        return tracked;
    }

    private static List<TmdbWatchProviderOffer> Streamable(IReadOnlyList<TmdbWatchProviderOffer> offers) =>
        offers
            .Where(offer => offer.MonetizationType == SubscriptionOffer
                && !offer.ProviderName.Contains(AdSupportedTierMark, StringComparison.OrdinalIgnoreCase))
            .DistinctBy(offer => offer.ProviderId)
            .ToList();

    private async Task<int> AnnounceAsync(
        StreamingArrival arrival,
        IReadOnlyList<FriendGroup> groups,
        DateTimeOffset now,
        CancellationToken ct)
    {
        var told = new HashSet<string>(StringComparer.Ordinal);
        var notified = 0;
        foreach (var group in groups.Where(group => group.Watchlist.Any(item => SameTitle(item, arrival.Title))))
        {
            var watchlist = await _groupWatchlists.ReadAsync(group, ct);
            if (watchlist.Find(arrival.Title) is null)
                continue;

            var members = new List<string> { group.OwnerId };
            members.AddRange(group.Members.Select(member => member.UserId));
            told.UnionWith(members);
            notified += await TellAsync(members, arrival, group, now, ct);
        }

        var listOwners = (await _watchlists.ListUserIdsWithTitleAsync(arrival.Title, ct))
            .Where(userId => !told.Contains(userId))
            .ToList();
        notified += await TellAsync(listOwners, arrival, null, now, ct);
        return notified;
    }

    private static bool SameTitle(MovieListItem item, MovieListTitle title) =>
        item.TmdbId == title.TmdbId && item.MediaType == title.MediaType;

    private async Task<int> TellAsync(
        List<string> userIds,
        StreamingArrival arrival,
        FriendGroup? group,
        DateTimeOffset now,
        CancellationToken ct)
    {
        if (userIds.Count == 0)
            return 0;

        var recipients = (await _users.ListByIdsAsync([.. userIds.Distinct(StringComparer.Ordinal)], ct))
            .Where(user => user.NotifiesOn(UserNotificationType.StreamingArrival))
            .ToList();
        if (recipients.Count == 0)
            return 0;

        var subscriptionsByUser = (await _subscriptions.ListByUserIdsAsync([.. recipients.Select(user => user.Id)], ct))
            .GroupBy(subscription => subscription.UserId, StringComparer.Ordinal)
            .ToDictionary(byUser => byUser.Key, byUser => (IReadOnlyList<PushSubscription>)byUser.ToList(), StringComparer.Ordinal);
        var push = ServerCopy.Push.StreamingArrival(
                arrival.MovieTitle,
                ServerCopy.Push.Platforms([.. arrival.Providers.Select(provider => provider.Name)]),
                group?.Name)
            .ToMessage(
                tag: $"streaming-{MediaTypeOf(arrival.Title)}-{arrival.Title.TmdbId}",
                url: FrontRoutes.CreateEventProposing(arrival.Title.TmdbId, arrival.Title.MediaType, group?.Id));
        var key = DedupKey(arrival, group);

        var notified = 0;
        foreach (var user in recipients)
        {
            var inApp = new UserNotification
            {
                UserId = user.Id,
                Type = UserNotificationType.StreamingArrival,
                MovieTitle = arrival.MovieTitle,
                TmdbId = arrival.Title.TmdbId,
                MediaType = arrival.Title.MediaType,
                Providers = arrival.Providers,
                GroupId = group?.Id,
                GroupName = group?.Name,
                IsRead = false,
                CreatedAt = now
            };
            try
            {
                var delivery = await _delivery.DeliverOnceAsync(inApp, key, subscriptionsByUser.GetValueOrDefault(user.Id) ?? [], push, ct);
                if (delivery.Reminded)
                    notified++;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                _logger.LogWarning(ex, "Streaming arrival of {TmdbId} could not be announced to account {UserId}", arrival.Title.TmdbId, user.Id);
            }
        }

        return notified;
    }

    private static string MediaTypeOf(MovieListTitle title) => title.MediaType == MovieMediaType.Tv ? "tv" : "movie";

    private static string DedupKey(StreamingArrival arrival, FriendGroup? group) =>
        $"{group?.Id ?? "list"}:{MediaTypeOf(arrival.Title)}:{arrival.Title.TmdbId}:{string.Join('-', arrival.Providers.Select(provider => provider.Name))}";

    private sealed record StreamingArrival(MovieListTitle Title, string MovieTitle, IReadOnlyList<StreamingProvider> Providers);
}
