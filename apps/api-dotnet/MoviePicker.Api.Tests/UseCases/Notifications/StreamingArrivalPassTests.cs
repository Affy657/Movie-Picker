using System.Globalization;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Notifications;

public sealed class StreamingArrivalPassTests
{
    private const string Lea = "user-lea";
    private const string Sam = "user-sam";
    private const string Zoe = "user-zoe";
    private const int Dune = 693134;
    private const int Barbie = 346698;
    private const int Netflix = 8;
    private const int CanalPlus = 381;
    private const int PrimeVideo = 119;

    private static readonly DateTimeOffset HalfPastSixInParis = new(2026, 12, 11, 17, 30, 0, TimeSpan.Zero);
    private static readonly TimeSpan NextDay = TimeSpan.FromHours(24);

    private readonly SteppingClock _clock = new(HalfPastSixInParis);
    private readonly InMemoryEventRepository _events = new(new InMemoryMovieRatingRepository());
    private readonly InMemoryMovieRepository _movies = new();
    private readonly InMemoryFriendGroupRepository _groups = new();
    private readonly InMemoryWatchlistRepository _watchlists = new();
    private readonly InMemoryStreamingTitleRepository _titles = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryPushSubscriptionRepository _subscriptions = new();
    private readonly InMemoryUserNotificationRepository _notifications = new();
    private readonly Mock<IPushNotificationSender> _sender = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly Dictionary<(int, MovieMediaType), TmdbMovieEnrichment?> _offers = [];
    private readonly InMemoryNotificationDedupRepository _dedup;

    public StreamingArrivalPassTests()
    {
        _dedup = new InMemoryNotificationDedupRepository(_clock);
        _sender.Setup(s => s.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(true);
        _tmdb.Setup(t => t.RefreshEnrichmentsAsync(
                It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(),
                It.IsAny<string>(),
                It.IsAny<CatalogLanguage>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<(int TmdbId, MovieMediaType MediaType)> keys, string _, CatalogLanguage _, CancellationToken _) =>
                (IReadOnlyDictionary<(int TmdbId, MovieMediaType MediaType), TmdbMovieEnrichment?>)keys
                    .Where(_offers.ContainsKey)
                    .ToDictionary(key => key, key => _offers[key]));
    }

    private StreamingArrivalPass Pass() => new(
        _groups,
        new GroupWatchlistReader(_events, _movies, _clock),
        _watchlists,
        _titles,
        _tmdb.Object,
        _users,
        _subscriptions,
        _sender.Object,
        _notifications,
        _dedup,
        Options.Create(new MoviePickerOptions { TmdbApiKey = "key" }),
        _clock,
        NullLogger<StreamingArrivalPass>.Instance);

    private async Task AccountAsync(string id, bool alertsOn = true)
    {
        var preferences = NotificationPreferenceDefaults.All().ToDictionary(pair => pair.Key, pair => pair.Value);
        preferences[UserNotificationType.StreamingArrival] = alertsOn;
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

    private async Task<FriendGroup> GroupAsync(string name, string owner, string[] members, params (int TmdbId, string Title)[] titles) =>
        await _groups.AddAsync(new FriendGroup
        {
            OwnerId = owner,
            Name = name,
            CreatedAt = HalfPastSixInParis.AddDays(-30),
            UpdatedAt = HalfPastSixInParis.AddDays(-30),
            Members = [.. members.Select(member => new FriendGroupMember(member, HalfPastSixInParis.AddDays(-30)))],
            Watchlist =
            [
                .. titles.Select(title => new MovieListItem
                {
                    TmdbId = title.TmdbId,
                    Title = title.Title,
                    Year = "2024",
                    AddedAt = HalfPastSixInParis.AddDays(-10),
                    AddedByUserId = owner
                })
            ]
        });

    private async Task PersonalListAsync(string userId, int tmdbId, string title) =>
        await _watchlists.AddAsync(new WatchlistItem
        {
            UserId = userId,
            TmdbId = tmdbId,
            Title = title,
            Year = "2024",
            CreatedAt = HalfPastSixInParis.AddDays(-10)
        });

    private void Offers(int tmdbId, params (int Id, string Name, string Type)[] providers) =>
        _offers[(tmdbId, MovieMediaType.Movie)] = new TmdbMovieEnrichment(
            7.5,
            [.. providers.Select(p => new TmdbWatchProviderOffer(p.Id, p.Name, $"https://image.tmdb.org/t/p/w92/{p.Id}.png", p.Type))],
            $"https://www.themoviedb.org/movie/{tmdbId}/watch",
            120);

    private async Task<List<UserNotification>> InboxOfAsync(string userId) =>
        (await _notifications.ListByUserIdAsync(userId)).Where(notice => notice.Type == UserNotificationType.StreamingArrival).ToList();

    private async Task FirstLookThenNextDayAsync()
    {
        await Pass().RunAsync();
        _clock.Advance(NextDay);
    }

    [Fact]
    public async Task EveryCheckedTitle_IsSavedInASingleWrite()
    {
        await AccountAsync(Lea);
        await GroupAsync("Ciné", Lea, [], (Dune, "Dune"), (Barbie, "Barbie"));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));
        Offers(Barbie, (CanalPlus, "Canal+", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(2, result.Checked);
        Assert.Equal(1, _titles.Writes);
    }

    [Fact]
    public async Task RunAsync_TheFirstLookAtATitle_RecordsItsPlatformsWithoutTellingAnyone()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune : Deuxième partie"));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(new StreamingArrivalResult(1, 0, 0), result);
        Assert.Empty(await InboxOfAsync(Lea));
        var known = Assert.Single(await _titles.ListAsync([new MovieListTitle(Dune, MovieMediaType.Movie)]));
        Assert.Equal([Netflix], known.KnownProviderIds);
        Assert.Equal(HalfPastSixInParis, known.CheckedAt);
    }

    [Fact]
    public async Task RunAsync_AsksTmdbAgainRatherThanReadingTheCache_SoTheWatchlistPagesFindTheOffersFresh()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune : Deuxième partie"));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var dune = (Dune, MovieMediaType.Movie);

        await Pass().RunAsync();

        _tmdb.Verify(
            t => t.RefreshEnrichmentsAsync(
                It.Is<IReadOnlyCollection<(int, MovieMediaType)>>(keys => keys.Contains(dune)),
                It.IsAny<string>(),
                CatalogLanguage.French,
                It.IsAny<CancellationToken>()),
            Times.Once);
        _tmdb.Verify(
            t => t.GetEnrichmentsAsync(
                It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(),
                It.IsAny<string>(),
                It.IsAny<CatalogLanguage>(),
                It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Fact]
    public async Task RunAsync_APlatformNewToATitleOfAGroupList_TellsEveryMemberOfTheGroup()
    {
        await AccountAsync(Lea);
        await AccountAsync(Sam);
        await AccountAsync(Zoe);
        var group = await GroupAsync("Les Cinéphiles", Lea, [Sam], (Dune, "Dune : Deuxième partie"));
        Offers(Dune, (CanalPlus, "Canal+", "rent"));
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(new StreamingArrivalResult(1, 1, 2), result);
        Assert.Empty(await InboxOfAsync(Zoe));
        Assert.Single(await InboxOfAsync(Sam));
        var notice = Assert.Single(await InboxOfAsync(Lea));
        Assert.Equal(
            ("Dune : Deuxième partie", group.Id, "Les Cinéphiles", Dune, MovieMediaType.Movie, false),
            (notice.MovieTitle, notice.GroupId, notice.GroupName, notice.TmdbId, notice.MediaType, notice.IsRead));
        Assert.Equal([new StreamingProvider("Netflix", "https://image.tmdb.org/t/p/w92/8.png")], notice.Providers);
        _sender.Verify(s => s.SendAsync(
            It.Is<PushSubscription>(sub => sub.UserId == Sam),
            It.Is<PushMessage>(push => push.Title == "Dune : Deuxième partie arrive sur Netflix"
                && push.Body == "Dans la liste « Les Cinéphiles »."
                && push.Url == "/new?movie=693134&mediaType=movie&group=" + group.Id
                && push.Tag == "streaming-movie-693134"),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RunAsync_RentingOrBuying_IsNoArrival()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        Offers(Dune, (CanalPlus, "Canal+", "rent"), (PrimeVideo, "Amazon Video", "buy"));

        var result = await Pass().RunAsync();

        Assert.Equal(0, result.Arrivals);
        Assert.Empty(await InboxOfAsync(Lea));
    }

    [Fact]
    public async Task RunAsync_APlatformThatLeftAndCameBack_IsNotAnnouncedAgain()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));
        await FirstLookThenNextDayAsync();
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(0, result.Arrivals);
        Assert.Empty(await InboxOfAsync(Lea));
    }

    [Fact]
    public async Task RunAsync_TwoPlatformsTheSameDay_MakeOneNotificationNamingBoth()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Barbie, "Barbie"));
        Offers(Barbie);
        await FirstLookThenNextDayAsync();
        Offers(Barbie, (CanalPlus, "Canal+", "flatrate"), (PrimeVideo, "Amazon Prime Video", "flatrate"));

        await Pass().RunAsync();

        var notice = Assert.Single(await InboxOfAsync(Lea));
        Assert.Equal(["Canal+", "Amazon Prime Video"], notice.Providers.Select(provider => provider.Name));
        _sender.Verify(s => s.SendAsync(
            It.IsAny<PushSubscription>(),
            It.Is<PushMessage>(push => push.Title == "Barbie arrive sur Canal+ et Amazon Prime Video"),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RunAsync_TheAdSupportedTierOfAKnownPlatform_IsNoArrival()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"), (1796, "Netflix Standard with Ads", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(0, result.Arrivals);
    }

    [Fact]
    public async Task RunAsync_ATitleCheckedLessThanADayAgo_IsLeftAlone()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune);
        await Pass().RunAsync();
        _clock.Advance(TimeSpan.FromHours(2));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(new StreamingArrivalResult(0, 0, 0), result);
    }

    [Fact]
    public async Task RunAsync_OutsideTheDaytimeHoursInParis_DoesNothing()
    {
        _clock.Advance(TimeSpan.FromHours(9));
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(new StreamingArrivalResult(0, 0, 0), result);
        Assert.Empty(await _titles.ListAsync([new MovieListTitle(Dune, MovieMediaType.Movie)]));
    }

    [Fact]
    public async Task RunAsync_ATitleOfAPersonalList_TellsItsOwner()
    {
        await AccountAsync(Lea);
        await AccountAsync(Sam);
        await PersonalListAsync(Sam, Dune, "Dune : Deuxième partie");
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(new StreamingArrivalResult(1, 1, 1), result);
        Assert.Empty(await InboxOfAsync(Lea));
        var notice = Assert.Single(await InboxOfAsync(Sam));
        Assert.Equal(("Dune : Deuxième partie", null, null, Dune), (notice.MovieTitle, notice.GroupId, notice.GroupName, notice.TmdbId));
        _sender.Verify(s => s.SendAsync(
            It.IsAny<PushSubscription>(),
            It.Is<PushMessage>(push => push.Body == "Dans votre liste À voir." && push.Url == "/new?movie=693134&mediaType=movie"),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RunAsync_ATitleInBothAGroupListAndAPersonalList_TellsTheMemberOnlyThroughTheGroup()
    {
        await AccountAsync(Lea);
        await AccountAsync(Sam);
        var group = await GroupAsync("Cinéphiles", Lea, [Sam], (Dune, "Dune"));
        await PersonalListAsync(Sam, Dune, "Dune");
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        await Pass().RunAsync();

        var notice = Assert.Single(await InboxOfAsync(Sam));
        Assert.Equal(group.Id, notice.GroupId);
    }

    [Fact]
    public async Task RunAsync_ATitleInTwoGroupLists_TellsTheMemberOncePerGroup()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        await GroupAsync("Famille", Lea, [], (Dune, "Dune"));
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        await Pass().RunAsync();

        Assert.Equal(["Cinéphiles", "Famille"], (await InboxOfAsync(Lea)).Select(notice => notice.GroupName).Order());
    }

    [Fact]
    public async Task RunAsync_RespectsAnAccountThatTurnedTheAlertsOff()
    {
        await AccountAsync(Lea, alertsOn: false);
        await AccountAsync(Sam);
        await GroupAsync("Cinéphiles", Lea, [Sam], (Dune, "Dune"));
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal(1, result.Notified);
        Assert.Empty(await InboxOfAsync(Lea));
    }

    [Fact]
    public async Task RunAsync_ATitleTheGroupHasSeenTogether_IsNoLongerAnnouncedToIt()
    {
        await AccountAsync(Lea);
        var group = await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        await HeldNightAsync(group.Id, Dune, HalfPastSixInParis.AddHours(-2));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));

        var result = await Pass().RunAsync();

        Assert.Equal((1, 0), (result.Arrivals, result.Notified));
        Assert.Empty(await InboxOfAsync(Lea));
    }

    [Fact]
    public async Task RunAsync_ATitleTmdbDoesNotAnswerFor_IsTriedAgainAtTheNextRun()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));

        var result = await Pass().RunAsync();
        _clock.Advance(TimeSpan.FromMinutes(30));
        Offers(Dune, (Netflix, "Netflix", "flatrate"));
        var retry = await Pass().RunAsync();

        Assert.Equal((0, 1), (result.Checked, retry.Checked));
    }

    [Fact]
    public async Task RunAsync_ChecksAtMostOneBatchOfTitlesPerRun_NeverCheckedFirst()
    {
        await AccountAsync(Lea);
        await GroupAsync("Cinéphiles", Lea, [], (Dune, "Dune"));
        Offers(Dune);
        await FirstLookThenNextDayAsync();
        for (var tmdbId = 1; tmdbId <= StreamingArrivalPass.BatchSize; tmdbId++)
        {
            await PersonalListAsync(Lea, tmdbId, $"Film {tmdbId}");
            Offers(tmdbId);
        }

        var result = await Pass().RunAsync();

        Assert.Equal(StreamingArrivalPass.BatchSize, result.Checked);
        var dune = Assert.Single(await _titles.ListAsync([new MovieListTitle(Dune, MovieMediaType.Movie)]));
        Assert.Equal(HalfPastSixInParis, dune.CheckedAt);
    }

    private async Task HeldNightAsync(string groupId, int tmdbId, DateTimeOffset pickedAt)
    {
        var night = await _events.AddAsync(new Event
        {
            Title = $"night-{tmdbId}",
            Slug = $"night-{tmdbId}",
            Date = pickedAt.AddDays(-1).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            Time = "21:00",
            CreatorUserId = Lea,
            GroupId = groupId,
            CreatedAt = pickedAt.AddDays(-2),
            UpdatedAt = pickedAt
        });
        var movie = await _movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = "p",
            TmdbId = tmdbId,
            Title = "Dune",
            Year = "2024",
            CreatedAt = pickedAt
        });
        await _events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = pickedAt }],
            ClosedAt = pickedAt
        });
    }
}
