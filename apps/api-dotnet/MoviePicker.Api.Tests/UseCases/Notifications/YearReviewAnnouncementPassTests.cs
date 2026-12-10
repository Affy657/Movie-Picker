using System.Globalization;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Notifications;

public sealed class YearReviewAnnouncementPassTests
{
    private const string Lea = "user-lea";
    private const string Sam = "user-sam";
    private const string Zoe = "user-zoe";
    private const string MarchNight = "2026-03-12";

    private static readonly DateTimeOffset HalfPastSixInParis = new(2026, 12, 10, 17, 30, 0, TimeSpan.Zero);

    private readonly SteppingClock _clock = new(HalfPastSixInParis);
    private readonly InMemoryMovieRatingRepository _ratings = new();
    private readonly InMemoryEventRepository _events;
    private readonly InMemoryParticipantRepository _participants = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryPushSubscriptionRepository _subscriptions = new();
    private readonly InMemoryUserNotificationRepository _notifications = new();
    private readonly Mock<IPushNotificationSender> _sender = new();
    private InMemoryNotificationDedupRepository _dedup;

    public YearReviewAnnouncementPassTests()
    {
        _events = new InMemoryEventRepository(_ratings);
        _dedup = new InMemoryNotificationDedupRepository(_clock);
        _sender.Setup(s => s.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
    }

    private YearReviewAnnouncementPass Pass() => new(
        _events,
        _participants,
        _users,
        _subscriptions,
        _sender.Object,
        _notifications,
        _dedup,
        _clock,
        NullLogger<YearReviewAnnouncementPass>.Instance);

    private async Task AccountAsync(string id, bool announcementsOn = true)
    {
        var preferences = NotificationPreferenceDefaults.All().ToDictionary(pair => pair.Key, pair => pair.Value);
        preferences[UserNotificationType.YearReview] = announcementsOn;
        await _users.AddAsync(new User
        {
            Id = id,
            Email = $"{id}@test.local",
            DisplayName = id,
            NotificationPreferences = preferences,
            CreatedAt = HalfPastSixInParis,
            UpdatedAt = HalfPastSixInParis
        });
        await _subscriptions.UpsertAsync(new PushSubscription { UserId = id, Endpoint = $"https://push.test/{id}", P256dh = "k", Auth = "a" });
    }

    private async Task NightAsync(string date, bool withWinner, params string?[] people)
    {
        var night = await _events.AddAsync(new Event
        {
            Title = $"Soirée {date}",
            Date = date,
            Time = "20:00",
            Slug = $"soiree-{date}-{Guid.NewGuid():N}",
            CreatedAt = HalfPastSixInParis.AddYears(-1),
            UpdatedAt = HalfPastSixInParis.AddYears(-1)
        });
        foreach (var userId in people)
            await _participants.AddAsync(new Participant { EventId = night.Id, Pseudo = userId ?? "Invité", UserId = userId });
        if (withWinner)
            await _events.UpdateAsync(night with { Winners = [new EventWinner { MovieId = "m-" + night.Id, PickedAt = PickedOn(date) }] });
    }

    private static DateTimeOffset PickedOn(string date) =>
        new(DateOnly.ParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture).ToDateTime(new TimeOnly(19, 30)), TimeSpan.Zero);

    private async Task<List<UserNotification>> InboxOfAsync(string userId) =>
        (await _notifications.ListByUserIdAsync(userId)).Where(notice => notice.Type == UserNotificationType.YearReview).ToList();

    private void VerifyPushesSent(int times) =>
        _sender.Verify(s => s.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()), Times.Exactly(times));

    [Fact]
    public async Task RunAsync_AnnouncesTheReviewToEveryAccountWithANightThisYear()
    {
        await AccountAsync(Lea);
        await AccountAsync(Sam);
        await NightAsync(MarchNight, withWinner: true, Lea, Sam, null);

        var result = await Pass().RunAsync();

        Assert.Equal(new YearReviewAnnouncementResult(2, 0), result);
        var notice = Assert.Single(await InboxOfAsync(Lea));
        Assert.Equal((HalfPastSixInParis, false), (notice.CreatedAt, notice.IsRead));
        Assert.Single(await InboxOfAsync(Sam));
        _sender.Verify(s => s.SendAsync(
            It.Is<PushSubscription>(sub => sub.UserId == Lea),
            It.Is<PushMessage>(push => push.Title == "Votre bilan 2026 est prêt"
                && push.Body == "Vos films, vos notes et vos partenaires de ciné de l'année."
                && push.Url == "/bilan/2026"
                && push.Tag == "year-review-2026"),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RunAsync_LeavesOutTheAccountsWithoutAFinishedNightWithAWinnerThisYear()
    {
        await AccountAsync(Lea);
        await AccountAsync(Sam);
        await AccountAsync(Zoe);
        await NightAsync(MarchNight, withWinner: false, Lea);
        await NightAsync("2025-12-20", withWinner: true, Sam);
        await NightAsync("2026-12-11", withWinner: true, Zoe);

        var result = await Pass().RunAsync();

        Assert.Equal(new YearReviewAnnouncementResult(0, 0), result);
        VerifyPushesSent(0);
    }

    [Fact]
    public async Task RunAsync_RespectsAnAccountThatTurnedTheAnnouncementOff()
    {
        await AccountAsync(Lea, announcementsOn: false);
        await AccountAsync(Sam);
        await NightAsync(MarchNight, withWinner: true, Lea, Sam);

        var result = await Pass().RunAsync();

        Assert.Equal(1, result.Announced);
        Assert.Empty(await InboxOfAsync(Lea));
        Assert.Single(await InboxOfAsync(Sam));
    }

    [Fact]
    public async Task RunAsync_AnnouncesTheReviewOnlyOncePerYear()
    {
        await AccountAsync(Lea);
        await NightAsync(MarchNight, withWinner: true, Lea);
        await Pass().RunAsync();

        _clock.Advance(TimeSpan.FromMinutes(30));
        var sameEvening = await Pass().RunAsync();
        _clock.Advance(TimeSpan.FromDays(9));
        _dedup = new InMemoryNotificationDedupRepository(_clock);
        var afterTheMarkersExpired = await Pass().RunAsync();

        Assert.Equal(0, sameEvening.Announced);
        Assert.Equal(0, afterTheMarkersExpired.Announced);
        Assert.Single(await InboxOfAsync(Lea));
        VerifyPushesSent(1);
    }

    [Fact]
    public async Task RunAsync_ClaimedByAnotherPass_LeavesTheAccountToIt()
    {
        await AccountAsync(Lea);
        await NightAsync(MarchNight, withWinner: true, Lea);
        await _dedup.TryClaimAsync(Lea, UserNotificationType.YearReview, "2026", NotificationDedupChannel.InApp);

        var result = await Pass().RunAsync();

        Assert.Equal(0, result.Announced);
        Assert.Empty(await InboxOfAsync(Lea));
        VerifyPushesSent(0);
    }

    [Fact]
    public async Task RunAsync_AnnouncesAgainTheNextYear()
    {
        await AccountAsync(Lea);
        await NightAsync("2025-03-12", withWinner: true, Lea);
        await NightAsync(MarchNight, withWinner: true, Lea);
        _clock.Advance(new DateTimeOffset(2025, 12, 1, 17, 0, 0, TimeSpan.Zero) - _clock.Now);
        await Pass().RunAsync();

        _clock.Advance(new DateTimeOffset(2026, 12, 1, 17, 0, 0, TimeSpan.Zero) - _clock.Now);
        var result = await Pass().RunAsync();

        Assert.Equal(1, result.Announced);
        Assert.Equal(2, (await InboxOfAsync(Lea)).Count);
    }

    [Theory]
    [InlineData(2026, 12, 10, 16, 59)]
    [InlineData(2026, 12, 10, 19, 0)]
    [InlineData(2026, 11, 30, 17, 30)]
    [InlineData(2027, 1, 2, 17, 30)]
    public async Task RunAsync_OutsideDecemberEveningsInParis_AnnouncesNothing(int year, int month, int day, int hour, int minute)
    {
        await AccountAsync(Lea);
        await NightAsync(MarchNight, withWinner: true, Lea);
        _clock.Advance(new DateTimeOffset(year, month, day, hour, minute, 0, TimeSpan.Zero) - _clock.Now);

        var result = await Pass().RunAsync();

        Assert.Equal(new YearReviewAnnouncementResult(0, 0), result);
        VerifyPushesSent(0);
    }

    [Fact]
    public async Task RunAsync_AnnouncesFromSixInTheEveningInParis()
    {
        await AccountAsync(Lea);
        await NightAsync(MarchNight, withWinner: true, Lea);
        _clock.Advance(new DateTimeOffset(2026, 12, 1, 17, 0, 0, TimeSpan.Zero) - _clock.Now);

        Assert.Equal(1, (await Pass().RunAsync()).Announced);
    }

    [Fact]
    public async Task RunAsync_CountsAFailedPush_AndStillFillsTheInbox()
    {
        await AccountAsync(Lea);
        await NightAsync(MarchNight, withWinner: true, Lea);
        _sender.Setup(s => s.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(false);

        var result = await Pass().RunAsync();

        Assert.Equal(new YearReviewAnnouncementResult(1, 1), result);
        Assert.Single(await InboxOfAsync(Lea));
    }

    [Fact]
    public async Task RunAsync_APushInError_DoesNotStopTheOthers_NorLoseTheInboxNotice()
    {
        await AccountAsync(Lea);
        await AccountAsync(Sam);
        await NightAsync(MarchNight, withWinner: true, Lea, Sam);
        _sender.Setup(s => s.SendAsync(It.Is<PushSubscription>(sub => sub.UserId == Lea), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("push service down"));

        var result = await Pass().RunAsync();

        Assert.Equal(new YearReviewAnnouncementResult(1, 1), result);
        Assert.Single(await InboxOfAsync(Lea));
        Assert.Single(await InboxOfAsync(Sam));
    }
}
