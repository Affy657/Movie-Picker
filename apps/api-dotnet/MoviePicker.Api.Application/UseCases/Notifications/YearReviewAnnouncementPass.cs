using System.Globalization;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Notifications;

public interface IYearReviewAnnouncementPass
{
    Task<YearReviewAnnouncementResult> RunAsync(CancellationToken ct = default);
}

public sealed record YearReviewAnnouncementResult(int Announced, int DeliveryFailures);

public sealed class YearReviewAnnouncementPass : IYearReviewAnnouncementPass
{
    public const int FirstParisHour = 18;
    public const int LastParisHourExclusive = 20;

    private static readonly YearReviewAnnouncementResult Nothing = new(0, 0);

    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IUserRepository _users;
    private readonly IPushSubscriptionRepository _subscriptions;
    private readonly IUserNotificationRepository _notifications;
    private readonly ReminderDelivery _delivery;
    private readonly TimeProvider _clock;
    private readonly ILogger<YearReviewAnnouncementPass> _logger;

    public YearReviewAnnouncementPass(
        IEventRepository events,
        IParticipantRepository participants,
        IUserRepository users,
        IPushSubscriptionRepository subscriptions,
        IPushNotificationSender sender,
        IUserNotificationRepository notifications,
        INotificationDedupRepository dedup,
        TimeProvider clock,
        ILogger<YearReviewAnnouncementPass> logger)
    {
        _events = events;
        _participants = participants;
        _users = users;
        _subscriptions = subscriptions;
        _notifications = notifications;
        _delivery = new ReminderDelivery(dedup, notifications, sender);
        _clock = clock;
        _logger = logger;
    }

    public static int? YearToAnnounceAt(DateTimeOffset now)
    {
        var paris = TimeZoneInfo.ConvertTime(now, EventSchedule.ParisTimeZone);
        var announcing = YearReviewCalendar.IsOpen(paris.Year, now)
            && paris.Hour >= FirstParisHour
            && paris.Hour < LastParisHourExclusive;
        return announcing ? paris.Year : null;
    }

    public async Task<YearReviewAnnouncementResult> RunAsync(CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        if (YearToAnnounceAt(now) is not { } year)
            return Nothing;

        var recipients = await RecipientsAsync(year, now, ct);
        if (recipients.Count == 0)
            return Nothing;

        _logger.LogInformation("Year review {Year}: {Count} account(s) to tell", year, recipients.Count);
        var subscriptionsByUser = (await _subscriptions.ListByUserIdsAsync(recipients.Select(user => user.Id).ToList(), ct))
            .GroupBy(subscription => subscription.UserId, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => (IReadOnlyList<PushSubscription>)group.ToList(), StringComparer.Ordinal);

        var announced = 0;
        var failures = 0;
        foreach (var user in recipients)
        {
            var delivery = await AnnounceAsync(user, year, now, subscriptionsByUser.GetValueOrDefault(user.Id) ?? [], ct);
            if (delivery.Reminded)
                announced++;
            if (delivery.PushFailed)
                failures++;
        }

        return new YearReviewAnnouncementResult(announced, failures);
    }

    private async Task<List<User>> RecipientsAsync(int year, DateTimeOffset now, CancellationToken ct)
    {
        var dayBeforeTheYear = new DateTimeOffset(year, 1, 1, 0, 0, 0, TimeSpan.Zero).AddDays(-1);
        var nightIds = (await _events.ListWithWinnerEndingBetweenAsync(dayBeforeTheYear, now, ct))
            .Where(night => YearReviewCalendar.Holds(night, year, now))
            .Select(night => night.Id)
            .ToList();
        if (nightIds.Count == 0)
            return [];

        var accountIds = (await _participants.ListByEventIdsAsync(nightIds, ct))
            .Select(participant => participant.UserId)
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .ToList();
        if (accountIds.Count == 0)
            return [];

        var alreadyTold = await _notifications.ListUserIdsNotifiedSinceAsync(
            accountIds, UserNotificationType.YearReview, YearReviewCalendar.OpeningOf(year), ct);
        var untold = accountIds.Where(userId => !alreadyTold.Contains(userId)).ToList();
        if (untold.Count == 0)
            return [];

        return (await _users.ListByIdsAsync(untold, ct))
            .Where(user => user.NotifiesOn(UserNotificationType.YearReview))
            .ToList();
    }

    private async Task<ReminderDeliveryResult> AnnounceAsync(
        User user,
        int year,
        DateTimeOffset now,
        IReadOnlyList<PushSubscription> subscriptions,
        CancellationToken ct)
    {
        var key = year.ToString(CultureInfo.InvariantCulture);
        var push = ServerCopy.Push.YearReviewReady(year).ToMessage(
            tag: $"year-review-{key}",
            url: FrontRoutes.PersonalYearReview(year));
        var inApp = new UserNotification
        {
            UserId = user.Id,
            Type = UserNotificationType.YearReview,
            IsRead = false,
            CreatedAt = now
        };
        try
        {
            return await _delivery.DeliverOnceAsync(inApp, key, subscriptions, push, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Year review {Year} could not be announced to account {UserId}", year, user.Id);
            return new ReminderDeliveryResult(false, true);
        }
    }
}
