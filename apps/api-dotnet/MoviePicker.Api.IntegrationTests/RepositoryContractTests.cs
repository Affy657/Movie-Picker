using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class RepositoryContractTests : IClassFixture<MoviePickerApplicationFactory>
{
    private readonly MoviePickerApplicationFactory _factory;

    public RepositoryContractTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private static readonly DateTimeOffset Now = new(2026, 9, 15, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset NotifiedAt = new DateTimeOffset(DateTime.UtcNow.Date, TimeSpan.Zero).AddHours(-12);

    private static Event NewEvent(string title) => new()
    {
        Id = string.Empty,
        Title = title,
        Date = "2026-12-24",
        Time = "20:30",
        Slug = "contract-" + Guid.NewGuid().ToString("N")[..10],
        CreatedAt = Now,
        UpdatedAt = Now
    };

    private static User NewUser(string prefix) => new()
    {
        Email = $"{prefix}-{Guid.NewGuid():N}@example.com",
        DisplayName = prefix,
        Handle = (prefix + Guid.NewGuid().ToString("N"))[..20],
        CreatedAt = Now,
        UpdatedAt = Now
    };

    private static WatchlistItem NewWatchlistItem(string userId, int tmdbId, int? runtimeMinutes, double? voteAverage) => new()
    {
        Id = string.Empty,
        UserId = userId,
        TmdbId = tmdbId,
        MediaType = MovieMediaType.Movie,
        Title = $"Film {tmdbId}",
        Year = "2001",
        RuntimeMinutes = runtimeMinutes,
        VoteAverage = voteAverage,
        CreatedAt = Now
    };

    [Fact]
    public async Task VoteSummaries_CountEveryVote_AndListOnlyTheUpVoters()
    {
        using var scope = _factory.Services.CreateScope();
        var votes = scope.ServiceProvider.GetRequiredService<IVoteRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var movieId = ObjectId.GenerateNewId().ToString();
        var downVotedMovieId = ObjectId.GenerateNewId().ToString();
        string[] upVoters = [ObjectId.GenerateNewId().ToString(), ObjectId.GenerateNewId().ToString()];
        var downVoter = ObjectId.GenerateNewId().ToString();
        foreach (var upVoter in upVoters)
            await votes.UpsertAsync(new Vote { EventId = eventId, MovieId = movieId, ParticipantId = upVoter, Value = 1 });
        await votes.UpsertAsync(new Vote { EventId = eventId, MovieId = movieId, ParticipantId = downVoter, Value = -1 });
        await votes.UpsertAsync(new Vote { EventId = eventId, MovieId = downVotedMovieId, ParticipantId = downVoter, Value = -1 });

        var summaries = await votes.AggregateSummariesByMovieIdsAsync(
            [movieId, downVotedMovieId, ObjectId.GenerateNewId().ToString()]);

        Assert.Equal(2, summaries.Count);
        Assert.Equal((1, 2, 1), (summaries[movieId].Score, summaries[movieId].Up, summaries[movieId].Down));
        Assert.Equal(upVoters.Order(), summaries[movieId].UpVoterIds.Order());
        Assert.Equal((-1, 0, 1), (summaries[downVotedMovieId].Score, summaries[downVotedMovieId].Up, summaries[downVotedMovieId].Down));
        Assert.Empty(summaries[downVotedMovieId].UpVoterIds);
    }

    [Fact]
    public async Task MovieList_KeepsTheProposalOrder_WhateverTheTmdbIds()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        int[] proposed = [900, 12, 450, 7];
        foreach (var tmdbId in proposed)
        {
            await movies.InsertAsync(new Movie
            {
                EventId = eventId,
                ParticipantId = ObjectId.GenerateNewId().ToString(),
                TmdbId = tmdbId,
                Title = $"Film {tmdbId}",
                Year = "2001",
                CreatedAt = Now,
                UpdatedAt = Now
            });
        }

        var listed = await movies.ListByEventIdAsync(eventId);

        Assert.Equal(proposed, listed.Select(movie => movie.TmdbId));
    }

    [Fact]
    public async Task MovieInsertedWithAnUntimedId_IsStoredButItsIdTellsNoProposalOrder()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var proposed = new List<Movie>();
        for (var tmdbId = 1; tmdbId <= 16; tmdbId++)
        {
            proposed.Add(await movies.InsertWithUntimedIdAsync(new Movie
            {
                EventId = eventId,
                ParticipantId = ObjectId.GenerateNewId().ToString(),
                TmdbId = tmdbId,
                Title = $"Film {tmdbId}",
                Year = "2001",
                CreatedAt = Now.AddMinutes(tmdbId),
                UpdatedAt = Now.AddMinutes(tmdbId)
            }));
        }

        var listed = await movies.ListByEventIdAsync(eventId);
        var ids = proposed.ConvertAll(movie => ObjectId.Parse(movie.Id));

        Assert.Equal(proposed.Select(m => m.Id).Order(), listed.Select(m => m.Id).Order());
        Assert.NotEqual(ids.Order(), ids);
        Assert.NotEqual(ids.Select(id => id.Timestamp).Order(), ids.Select(id => id.Timestamp));
        Assert.Equal(proposed[0].TmdbId, (await movies.GetByIdAndEventIdAsync(proposed[0].Id, eventId))?.TmdbId);
    }

    [Fact]
    public async Task MovieTitles_ListOnlyTheTitleOfEachRequestedProposal()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var inserted = new List<Movie>();
        foreach (var (tmdbId, mediaType) in new[] { (603, MovieMediaType.Movie), (1399, MovieMediaType.Tv), (680, MovieMediaType.Movie) })
        {
            inserted.Add(await movies.InsertAsync(new Movie
            {
                EventId = eventId,
                ParticipantId = ObjectId.GenerateNewId().ToString(),
                TmdbId = tmdbId,
                MediaType = mediaType,
                Title = $"Film {tmdbId}",
                Year = "2001",
                CreatedAt = Now,
                UpdatedAt = Now
            }));
        }

        var titles = await movies.ListTitlesByIdsAsync(
            [inserted[0].Id, inserted[1].Id, inserted[1].Id, ObjectId.GenerateNewId().ToString(), " "]);

        Assert.Equal(
            [new MovieListTitle(603, MovieMediaType.Movie), new MovieListTitle(1399, MovieMediaType.Tv)],
            titles.OrderBy(title => title.TmdbId));
        Assert.Empty(await movies.ListTitlesByIdsAsync([]));
    }

    [Fact]
    public async Task EventLookup_ResolvesTheSlug_ButNeverTheEventId()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Lookup"));

        Assert.Equal(created.Id, (await events.GetBySlugAsync(created.Slug))?.Id);
        Assert.Null(await events.GetBySlugAsync(created.Id));
    }

    [Fact]
    public async Task RecapLookup_ResolvesTheRecapSlug_ButNeverTheNightSlug()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Recap") with { RecapSlug = "recap-" + Guid.NewGuid().ToString("N")[..10] });

        Assert.Equal(created.Id, (await events.GetByRecapSlugAsync(created.RecapSlug!))?.Id);
        Assert.Null(await events.GetByRecapSlugAsync(created.Slug));
        Assert.Null(await events.GetByRecapSlugAsync(" "));
    }

    [Fact]
    public async Task Events_FindTheTitleMatchesAmongTheCreatedJoinedAndGroupNights()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = $"zq{Guid.NewGuid():N}"[..10];
        var creatorId = ObjectId.GenerateNewId().ToString();
        var groupId = ObjectId.GenerateNewId().ToString();
        var created = await events.AddAsync(NewEvent($"Ciné {marker} créé") with { CreatorUserId = creatorId });
        var joined = await events.AddAsync(NewEvent($"CINE {marker} rejoint") with { CreatorUserId = ObjectId.GenerateNewId().ToString() });
        var ofGroup = await events.AddAsync(NewEvent($"Ciné {marker} du groupe") with { GroupId = groupId });
        await events.AddAsync(NewEvent($"Ciné {marker} d'un autre") with { CreatorUserId = ObjectId.GenerateNewId().ToString() });
        await events.AddAsync(NewEvent("Autre titre") with { CreatorUserId = creatorId });

        var found = await events.ListTitleMatchesAsync(creatorId, [joined.Id], [groupId], $"cinê {marker}".ToUpperInvariant());
        var createdOnly = await events.ListTitleMatchesAsync(creatorId, [], [], $"cine {marker}");

        Assert.Equal(new[] { created.Id, joined.Id, ofGroup.Id }.Order(), found.Select(night => night.Id).Order());
        Assert.Equal([created.Id], createdOnly.Select(night => night.Id));
        Assert.Empty(await events.ListTitleMatchesAsync(creatorId, [joined.Id], [groupId], "  "));
    }

    [Fact]
    public async Task GroupNights_AreListedByTheirGroups_AndKeepTheirGroupThroughAnUpdate()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var groupId = Guid.NewGuid().ToString("N")[..24];
        var otherGroupId = Guid.NewGuid().ToString("N")[..24];
        var night = await events.AddAsync(NewEvent("Jeudi ciné") with { GroupId = groupId });
        var otherNight = await events.AddAsync(NewEvent("Famille") with { GroupId = otherGroupId });
        await events.AddAsync(NewEvent("Sans groupe"));

        Assert.Equal([night.Id], (await events.ListOpenByGroupIdsAsync([groupId], Now)).Select(e => e.Id));

        var renamed = await events.UpdateAsync(night with { Title = "Jeudi ciné bis" });

        Assert.Equal(groupId, renamed.GroupId);
        Assert.Equal(
            new[] { night.Id, otherNight.Id }.Order(),
            (await events.ListOpenByGroupIdsAsync([groupId, otherGroupId], Now)).Select(e => e.Id).Order());
        Assert.Empty(await events.ListOpenByGroupIdsAsync([], Now));

        Assert.Equal(1, await events.DetachGroupsAsync([groupId]));

        Assert.Empty(await events.ListOpenByGroupIdsAsync([groupId], Now));
        Assert.Null(Assert.Single(await events.ListByIdsAsync([night.Id])).GroupId);
        Assert.Equal([otherNight.Id], (await events.ListOpenByGroupIdsAsync([otherGroupId], Now)).Select(e => e.Id));
    }

    [Fact]
    public async Task OpenGroupNights_LeaveOutTheClosedOnes_AndThoseOverForLongerThanTheAutoCloseDelay()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var groupId = ObjectId.GenerateNewId().ToString();
        Event OfTheGroup(string title, string date) => NewEvent(title) with { GroupId = groupId, Date = date, Time = "20:00" };
        var upcoming = await events.AddAsync(OfTheGroup("upcoming", "2026-09-20"));
        var onHold = await events.AddAsync(OfTheGroup("on hold", "2026-09-14"));
        var lastWeek = await events.AddAsync(OfTheGroup("last week", "2026-09-08"));
        var undated = await events.AddAsync(OfTheGroup("undated", string.Empty));
        await events.AddAsync(OfTheGroup("long over", "2026-09-01"));
        await events.AddAsync(OfTheGroup("closed", "2026-09-20") with { ClosedAt = Now });
        await events.AddAsync(NewEvent("other group") with { GroupId = ObjectId.GenerateNewId().ToString(), Date = "2026-09-20" });

        var open = await events.ListOpenByGroupIdsAsync([groupId], Now);

        Assert.Equal(
            new[] { upcoming.Id, onHold.Id, lastWeek.Id, undated.Id }.Order(),
            open.Select(night => night.Id).Order());
    }

    [Fact]
    public async Task NightWithoutRecapSlug_IsListedForTheBackfill_UntilItKeepsOne()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var bare = await events.AddAsync(NewEvent("Sans recap"));

        Assert.Contains(await events.ListMissingRecapSlugAsync(10_000), e => e.Id == bare.Id);

        var recapSlug = "recap-" + Guid.NewGuid().ToString("N")[..10];
        await events.UpdateAsync(bare with { RecapSlug = recapSlug });

        Assert.DoesNotContain(await events.ListMissingRecapSlugAsync(10_000), e => e.Id == bare.Id);
        Assert.Equal(recapSlug, (await events.GetBySlugAsync(bare.Slug))?.RecapSlug);
    }

    [Fact]
    public async Task PushSubscriptionUpsert_ForAnotherUser_MovesTheEndpointToThatUser()
    {
        using var scope = _factory.Services.CreateScope();
        var subscriptions = scope.ServiceProvider.GetRequiredService<IPushSubscriptionRepository>();
        var previousOwner = ObjectId.GenerateNewId().ToString();
        var newOwner = ObjectId.GenerateNewId().ToString();
        var endpoint = "https://fcm.googleapis.com/fcm/send/" + Guid.NewGuid().ToString("N");
        PushSubscription Subscription(string userId) => new()
        {
            UserId = userId,
            Endpoint = endpoint,
            P256dh = "key",
            Auth = "auth",
            CreatedAt = Now
        };

        await subscriptions.UpsertAsync(Subscription(previousOwner));
        await subscriptions.UpsertAsync(Subscription(newOwner));

        Assert.Empty(await subscriptions.ListByUserIdAsync(previousOwner));
        Assert.Equal(endpoint, (await subscriptions.ListByUserIdAsync(newOwner)).Single().Endpoint);
    }

    [Fact]
    public async Task NotifiedSince_ListsTheAccountsThatGotANoticeOfThatTypeFromThatTimeOn()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var announced = ObjectId.GenerateNewId().ToString();
        var announcedLastYear = ObjectId.GenerateNewId().ToString();
        var otherNotice = ObjectId.GenerateNewId().ToString();
        var notAsked = ObjectId.GenerateNewId().ToString();
        var now = DateTimeOffset.UtcNow;
        UserNotification Notice(string userId, UserNotificationType type, DateTimeOffset createdAt) =>
            new() { UserId = userId, Type = type, CreatedAt = createdAt };
        await notifications.AddAsync(Notice(announced, UserNotificationType.YearReview, now));
        await notifications.AddAsync(Notice(announcedLastYear, UserNotificationType.YearReview, now.AddDays(-30)));
        await notifications.AddAsync(Notice(otherNotice, UserNotificationType.EventPending, now));
        await notifications.AddAsync(Notice(notAsked, UserNotificationType.YearReview, now));

        var notified = await notifications.ListUserIdsNotifiedSinceAsync(
            [announced, announcedLastYear, otherNotice], UserNotificationType.YearReview, now.AddDays(-1));

        Assert.Equal([announced], notified);
    }

    [Fact]
    public async Task NotificationExistsSince_IgnoresTheNoticesOfAnEarlierWindow()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        var eventId = ObjectId.GenerateNewId().ToString();
        await notifications.AddAsync(new UserNotification
        {
            UserId = userId,
            Type = UserNotificationType.EventPending,
            EventId = eventId,
            CreatedAt = NotifiedAt.AddDays(-7)
        });

        Assert.True(await notifications.ExistsSinceAsync(userId, UserNotificationType.EventPending, eventId, NotifiedAt.AddDays(-8)));
        Assert.False(await notifications.ExistsSinceAsync(userId, UserNotificationType.EventPending, eventId, NotifiedAt.AddDays(-1)));
    }

    [Fact]
    public async Task HasUnread_LooksAtOneTypeOfOnePerson_UntilItIsRead()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        await notifications.AddAsync(new UserNotification { UserId = userId, Type = UserNotificationType.NotificationFailed, CreatedAt = NotifiedAt });

        Assert.True(await notifications.HasUnreadAsync(userId, UserNotificationType.NotificationFailed));
        Assert.False(await notifications.HasUnreadAsync(userId, UserNotificationType.PhotoReported));
        Assert.False(await notifications.HasUnreadAsync(ObjectId.GenerateNewId().ToString(), UserNotificationType.NotificationFailed));

        await notifications.MarkAllReadAsync(userId);

        Assert.False(await notifications.HasUnreadAsync(userId, UserNotificationType.NotificationFailed));
    }

    [Fact]
    public async Task PhotoReportedNotifications_KeepWhichPhotoWasReported()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        await notifications.AddAsync(new UserNotification
        {
            UserId = userId,
            Type = UserNotificationType.PhotoReported,
            ActorHandle = "marco_b",
            ReportedPhoto = ReportedPhotoKind.Banner,
            CreatedAt = NotifiedAt
        });

        var stored = Assert.Single(await notifications.ListByUserIdAsync(userId));

        Assert.Equal((UserNotificationType.PhotoReported, ReportedPhotoKind.Banner), (stored.Type, stored.ReportedPhoto));
    }

    [Fact]
    public async Task StreamingArrivalNotifications_KeepTheTitleAndItsPlatforms()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        await notifications.AddAsync(new UserNotification
        {
            UserId = userId,
            Type = UserNotificationType.StreamingArrival,
            MovieTitle = "Severance",
            TmdbId = 95396,
            MediaType = MovieMediaType.Tv,
            Providers = [new StreamingProvider("Apple TV+", "https://image.tmdb.org/t/p/w92/apple.png"), new StreamingProvider("Canal+", null)],
            CreatedAt = NotifiedAt
        });

        var stored = Assert.Single(await notifications.ListByUserIdAsync(userId));

        Assert.Equal((95396, MovieMediaType.Tv), (stored.TmdbId, stored.MediaType));
        Assert.Equal([new StreamingProvider("Apple TV+", "https://image.tmdb.org/t/p/w92/apple.png"), new StreamingProvider("Canal+", null)], stored.Providers);
    }

    [Fact]
    public async Task StreamingTitles_AreReplacedOnSave_AndListedByTitle()
    {
        using var scope = _factory.Services.CreateScope();
        var titles = scope.ServiceProvider.GetRequiredService<IStreamingTitleRepository>();
        var tmdbId = Random.Shared.Next(1_000_000, 9_000_000);
        await titles.SaveAllAsync([]);
        await titles.SaveAllAsync([new StreamingTitle { TmdbId = tmdbId, MediaType = MovieMediaType.Tv, KnownProviderIds = [8], CheckedAt = Now.AddDays(-1) }]);
        await titles.SaveAllAsync(
        [
            new StreamingTitle { TmdbId = tmdbId, MediaType = MovieMediaType.Tv, KnownProviderIds = [8, 381], CheckedAt = Now },
            new StreamingTitle { TmdbId = tmdbId + 1, MediaType = MovieMediaType.Tv, KnownProviderIds = [], CheckedAt = Now },
        ]);

        var listed = await titles.ListAsync([new MovieListTitle(tmdbId, MovieMediaType.Tv), new MovieListTitle(tmdbId, MovieMediaType.Movie)]);

        var title = Assert.Single(listed);
        Assert.Equal((tmdbId, MovieMediaType.Tv, Now), (title.TmdbId, title.MediaType, title.CheckedAt));
        Assert.Equal([8, 381], title.KnownProviderIds);
    }

    [Fact]
    public async Task Watchlists_ListEachTrackedTitleOnce_AndWhoKeepsIt()
    {
        using var scope = _factory.Services.CreateScope();
        var watchlists = scope.ServiceProvider.GetRequiredService<IWatchlistRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var sam = ObjectId.GenerateNewId().ToString();
        var tmdbId = Random.Shared.Next(1_000_000, 9_000_000);
        await watchlists.AddAsync(NewWatchlistItem(lea, tmdbId, null, null));
        await watchlists.AddAsync(NewWatchlistItem(sam, tmdbId, null, null));

        var tracked = (await watchlists.ListTrackedTitlesAsync()).Where(title => title.TmdbId == tmdbId).ToList();
        var keepers = await watchlists.ListUserIdsWithTitleAsync(new MovieListTitle(tmdbId, MovieMediaType.Movie));

        Assert.Equal([new TrackedTitle(tmdbId, MovieMediaType.Movie, $"Film {tmdbId}")], tracked);
        Assert.Equal([lea, sam], keepers.Order(StringComparer.Ordinal));
        Assert.Empty(await watchlists.ListUserIdsWithTitleAsync(new MovieListTitle(tmdbId, MovieMediaType.Tv)));
    }

    [Fact]
    public async Task Watchlists_ShareTheTitlesThatEnoughOfTheGivenUsersKeep_WithTheirLatestCopy()
    {
        using var scope = _factory.Services.CreateScope();
        var watchlists = scope.ServiceProvider.GetRequiredService<IWatchlistRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var sam = ObjectId.GenerateNewId().ToString();
        var noe = ObjectId.GenerateNewId().ToString();
        var outsider = ObjectId.GenerateNewId().ToString();
        var shared = Random.Shared.Next(1_000_000, 9_000_000);
        var alone = shared + 1;
        var withOutsider = shared + 2;
        await watchlists.AddAsync(NewWatchlistItem(lea, shared, null, null));
        await watchlists.AddAsync(NewWatchlistItem(sam, shared, 120, 7.1) with { Title = "Latest", CreatedAt = Now.AddHours(1) });
        await watchlists.AddAsync(NewWatchlistItem(noe, shared, null, null) with { MediaType = MovieMediaType.Tv });
        await watchlists.AddAsync(NewWatchlistItem(lea, alone, null, null));
        await watchlists.AddAsync(NewWatchlistItem(lea, withOutsider, null, null));
        await watchlists.AddAsync(NewWatchlistItem(outsider, withOutsider, null, null));

        var titles = await watchlists.ListSharedTitlesAsync([lea, sam, noe], minUsers: 2);

        var title = Assert.Single(titles);
        Assert.Equal(
            (shared, MovieMediaType.Movie, "Latest", 120, 7.1, sam),
            (title.Latest.TmdbId, title.Latest.MediaType, title.Latest.Title, title.Latest.RuntimeMinutes, title.Latest.VoteAverage, title.Latest.UserId));
        Assert.Equal(new[] { lea, sam }.Order(StringComparer.Ordinal), title.UserIds.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task ListInvitationNotifications_KeepTheirList_AndAreDeletedByList()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var sam = ObjectId.GenerateNewId().ToString();
        var listId = ObjectId.GenerateNewId().ToString();
        var otherListId = ObjectId.GenerateNewId().ToString();
        UserNotification Invitation(string userId, string list) => new()
        {
            UserId = userId,
            Type = UserNotificationType.ListInvitation,
            ListId = list,
            ListName = "Halloween",
            CreatedAt = NotifiedAt
        };
        await notifications.AddAsync(Invitation(lea, listId));
        await notifications.AddAsync(Invitation(sam, listId));
        await notifications.AddAsync(Invitation(sam, otherListId));

        var stored = Assert.Single(await notifications.ListByUserIdAsync(lea));
        Assert.Equal((listId, "Halloween"), (stored.ListId, stored.ListName));

        Assert.Equal(1, await notifications.DeleteByListAsync(listId, sam));
        Assert.Equal([otherListId], (await notifications.ListByUserIdAsync(sam)).Select(n => n.ListId));
        Assert.Equal(1, await notifications.DeleteByListAsync(listId));
        Assert.Empty(await notifications.ListByUserIdAsync(lea));
        Assert.Single(await notifications.ListByUserIdAsync(sam));
    }

    [Fact]
    public async Task ListInvitationNotifications_OfSeveralLists_AreDeletedTogether()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var sam = ObjectId.GenerateNewId().ToString();
        var first = ObjectId.GenerateNewId().ToString();
        var second = ObjectId.GenerateNewId().ToString();
        var kept = ObjectId.GenerateNewId().ToString();
        UserNotification Invitation(string userId, string list) => new()
        {
            UserId = userId,
            Type = UserNotificationType.ListInvitation,
            ListId = list,
            ListName = "Halloween",
            CreatedAt = NotifiedAt
        };
        await notifications.AddAsync(Invitation(lea, first));
        await notifications.AddAsync(Invitation(sam, second));
        await notifications.AddAsync(Invitation(sam, kept));

        Assert.Equal(2, await notifications.DeleteByListsAsync([first, second]));
        Assert.Empty(await notifications.ListByUserIdAsync(lea));
        Assert.Equal([kept], (await notifications.ListByUserIdAsync(sam)).Select(n => n.ListId));
        Assert.Equal(0, await notifications.DeleteByListsAsync([]));
    }

    [Fact]
    public async Task GroupInvitationNotifications_KeepTheirGroup_AndAreDeletedByGroup()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var sam = ObjectId.GenerateNewId().ToString();
        var groupId = ObjectId.GenerateNewId().ToString();
        var otherGroupId = ObjectId.GenerateNewId().ToString();
        UserNotification Invitation(string userId, string group) => new()
        {
            UserId = userId,
            Type = UserNotificationType.GroupInvitation,
            GroupId = group,
            GroupName = "Les cinéphiles",
            CreatedAt = NotifiedAt
        };
        await notifications.AddAsync(Invitation(lea, groupId));
        await notifications.AddAsync(Invitation(sam, groupId));
        await notifications.AddAsync(Invitation(sam, otherGroupId));
        await notifications.AddAsync(Invitation(sam, groupId) with { Type = UserNotificationType.GroupNight, EventId = "night-1" });
        await notifications.AddAsync(new UserNotification
        {
            UserId = sam,
            Type = UserNotificationType.ListInvitation,
            ListId = groupId,
            ListName = "Halloween",
            CreatedAt = NotifiedAt
        });

        var stored = Assert.Single(await notifications.ListByUserIdAsync(lea));
        Assert.Equal((UserNotificationType.GroupInvitation, groupId, "Les cinéphiles", (string?)null), (stored.Type, stored.GroupId, stored.GroupName, stored.ListId));

        Assert.Equal(1, await notifications.DeleteGroupInvitationAsync(groupId, sam));
        Assert.Equal(
            [UserNotificationType.GroupNight],
            (await notifications.ListByUserIdAsync(sam)).Where(n => n.GroupId == groupId).Select(n => n.Type));
        Assert.Equal(2, await notifications.DeleteByGroupAsync(groupId));
        Assert.Empty(await notifications.ListByUserIdAsync(lea));
        Assert.Equal(2, (await notifications.ListByUserIdAsync(sam)).Count);
    }

    [Fact]
    public async Task GroupInvitationNotifications_OfSeveralGroups_AreDeletedTogether()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var sam = ObjectId.GenerateNewId().ToString();
        var first = ObjectId.GenerateNewId().ToString();
        var second = ObjectId.GenerateNewId().ToString();
        var kept = ObjectId.GenerateNewId().ToString();
        UserNotification Invitation(string userId, string group) => new()
        {
            UserId = userId,
            Type = UserNotificationType.GroupInvitation,
            GroupId = group,
            GroupName = "Les cinéphiles",
            CreatedAt = NotifiedAt
        };
        await notifications.AddAsync(Invitation(lea, first));
        await notifications.AddAsync(Invitation(sam, second));
        await notifications.AddAsync(Invitation(sam, kept));

        Assert.Equal(2, await notifications.DeleteByGroupsAsync([first, second]));
        Assert.Empty(await notifications.ListByUserIdAsync(lea));
        Assert.Equal([kept], (await notifications.ListByUserIdAsync(sam)).Select(n => n.GroupId));
        Assert.Equal(0, await notifications.DeleteByGroupsAsync([]));
    }

    [Fact]
    public async Task WithheldNotification_StaysOutOfTheInboxButCountsAsSent()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var withheldFor = ObjectId.GenerateNewId().ToString();
        var deliveredTo = ObjectId.GenerateNewId().ToString();
        var eventId = ObjectId.GenerateNewId().ToString();
        await notifications.AddAsync(new UserNotification
        {
            UserId = withheldFor,
            Type = UserNotificationType.EventInvitation,
            EventId = eventId,
            IsWithheld = true,
            CreatedAt = NotifiedAt
        });
        await notifications.AddAsync(new UserNotification
        {
            UserId = deliveredTo,
            Type = UserNotificationType.EventInvitation,
            EventId = eventId,
            CreatedAt = NotifiedAt
        });

        Assert.Empty(await notifications.ListByUserIdAsync(withheldFor));
        Assert.Equal(0, await notifications.GetUnreadCountAsync(withheldFor));
        Assert.True(await notifications.ExistsAsync(withheldFor, UserNotificationType.EventInvitation, eventId));
        Assert.Single(await notifications.ListByUserIdAsync(deliveredTo));
        Assert.Equal(1, await notifications.GetUnreadCountAsync(deliveredTo));
        var invited = await notifications.ListUserIdsByTypeAndEventAsync(UserNotificationType.EventInvitation, eventId);
        Assert.Contains(withheldFor, invited);
        Assert.Contains(deliveredTo, invited);
    }

    [Fact]
    public async Task NotificationExistsFromActor_MatchesTheRecipientTheTypeAndTheActor()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        var otherUserId = ObjectId.GenerateNewId().ToString();
        var actor = "actor" + Guid.NewGuid().ToString("N")[..12];
        await notifications.AddAsync(new UserNotification
        {
            UserId = userId,
            Type = UserNotificationType.NewFollower,
            ActorHandle = actor,
            CreatedAt = NotifiedAt
        });

        Assert.True(await notifications.ExistsFromActorAsync(userId, UserNotificationType.NewFollower, actor));
        Assert.False(await notifications.ExistsFromActorAsync(userId, UserNotificationType.NewFollower, actor + "x"));
        Assert.False(await notifications.ExistsFromActorAsync(userId, UserNotificationType.ParticipantJoined, actor));
        Assert.False(await notifications.ExistsFromActorAsync(otherUserId, UserNotificationType.NewFollower, actor));
    }

    [Fact]
    public async Task LetterboxdPendingChoices_RecordsTheCountAndTheKeysWithoutTouchingTheRest()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("lbx") with { LetterboxdUsername = "lbx_user" });

        await users.RecordLetterboxdPendingChoicesAsync(created.Id, 2, ["dune-part-two", "solaris"]);

        var stored = await users.GetByIdAsync(created.Id);
        Assert.NotNull(stored);
        Assert.Equal(2, stored.LetterboxdPendingReconciliationCount);
        Assert.Equal(["dune-part-two", "solaris"], stored.LetterboxdPendingChoiceKeys);
        Assert.Equal("lbx_user", stored.LetterboxdUsername);
        Assert.True(stored.Version > created.Version);
    }

    [Fact]
    public async Task LetterboxdSyncTogglesAndLinkedCounts_AreStoredWithoutTouchingTheRest()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("lbt") with { LetterboxdUsername = "lbt_user" });

        var updated = await users.UpdateAsync(created with { LetterboxdSyncWatched = false });
        await users.SetLetterboxdLinkedCountsAsync(created.Id, 6, 42);

        var stored = await users.GetByIdAsync(created.Id);
        Assert.NotNull(stored);
        Assert.Equal((true, true), (created.LetterboxdSyncWatchlist, created.LetterboxdSyncWatched));
        Assert.Equal(
            (true, false, 6, 42, "lbt_user"),
            (stored.LetterboxdSyncWatchlist, stored.LetterboxdSyncWatched, stored.LetterboxdWatchlistCount, stored.LetterboxdWatchedCount, stored.LetterboxdUsername));
        Assert.True(stored.Version > updated.Version);
    }

    [Fact]
    public async Task WatchedDefaults_MissingFromAnOlderDocument_KeepTheVisibilityAndLeaveTheWatchedSyncOff()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        var created = await users.AddAsync(NewUser("lbo") with { LetterboxdSyncWatchlist = false, LetterboxdSyncWatched = true, IsWatchedPublic = false });

        await database.GetCollection<BsonDocument>("users").UpdateOneAsync(
            new BsonDocument("_id", ObjectId.Parse(created.Id)),
            new BsonDocument("$unset", new BsonDocument { { "letterboxdSyncWatchlist", "" }, { "letterboxdSyncWatched", "" }, { "isWatchedPublic", "" } }));
        var stored = await users.GetByIdAsync(created.Id);

        Assert.Equal((true, false, true), (stored!.LetterboxdSyncWatchlist, stored.LetterboxdSyncWatched, stored.IsWatchedPublic));
    }

    [Fact]
    public async Task MovieCount_CountsOnlyTheFilmsOfThatNight()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        foreach (var (targetEvent, tmdbId) in new[] { (eventId, 1), (eventId, 2), (ObjectId.GenerateNewId().ToString(), 3) })
        {
            await movies.InsertAsync(new Movie
            {
                Id = string.Empty,
                EventId = targetEvent,
                ParticipantId = ObjectId.GenerateNewId().ToString(),
                TmdbId = tmdbId,
                Title = $"Film {tmdbId}",
                Year = "2001",
                CreatedAt = Now,
                UpdatedAt = Now
            });
        }

        Assert.Equal(2, await movies.CountByEventIdAsync(eventId));
    }

    [Fact]
    public async Task MovieTitleLookup_TellsARemakeFromTheFilmAlreadyProposed()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        await movies.InsertAsync(new Movie
        {
            Id = string.Empty,
            EventId = eventId,
            ParticipantId = ObjectId.GenerateNewId().ToString(),
            TmdbId = 8587,
            Title = "Le Roi lion",
            Year = "1994",
            CreatedAt = Now,
            UpdatedAt = Now
        });

        Assert.True(await movies.ExistsByEventAndTitleCaseInsensitiveAsync(eventId, "le roi LION", "1994"));
        Assert.False(await movies.ExistsByEventAndTitleCaseInsensitiveAsync(eventId, "Le Roi lion", "2019"));
    }

    [Theory]
    [InlineData("2020", " 2020 ", true)]
    [InlineData("", "  ", true)]
    [InlineData("", null, true)]
    [InlineData(" 2020", "2020", false)]
    [InlineData("  ", null, false)]
    [InlineData("  ", "", false)]
    public async Task MovieTitleLookup_TrimsTheRequestedYearButComparesTheStoredOneAsWritten(
        string storedYear,
        string? requestedYear,
        bool expected)
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        await movies.InsertAsync(NewMovie(eventId, ObjectId.GenerateNewId().ToString(), 862, "Toy Story") with { Year = storedYear });

        Assert.Equal(expected, await movies.ExistsByEventAndTitleCaseInsensitiveAsync(eventId, "Toy Story", requestedYear));
    }

    [Fact]
    public async Task EventUpdate_WithTheVersionJustRead_SucceedsAndIncrementsVersion()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Version 0"));

        var updated = await events.UpdateAsync(created with { Title = "Version 1" });

        Assert.Equal(created.Version + 1, updated.Version);
        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.Equal("Version 1", reloaded!.Title);
        Assert.Equal(updated.Version, reloaded.Version);
    }

    [Fact]
    public async Task EventUpdate_WithAStaleCopy_ThrowsConflictAndKeepsTheFirstWrite()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Original"));
        var hostA = await events.GetBySlugAsync(created.Slug);
        var hostB = await events.GetBySlugAsync(created.Slug);

        await events.UpdateAsync(hostA! with { Title = "Écrit par A" });
        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            events.UpdateAsync(hostB! with { Title = "Écrit par B" }));

        Assert.Equal("concurrent_update", ex.Reason);
        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.Equal("Écrit par A", reloaded!.Title);
    }

    [Fact]
    public async Task EventUpdate_AfterATargetedUpdate_ThrowsConflictForTheStaleCopy()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Nettoyage"));
        var stale = await events.GetBySlugAsync(created.Slug);

        Assert.True(await events.MarkWatchlistCleanedAsync(created.Id, Now.AddHours(1)));

        await Assert.ThrowsAsync<ConflictException>(() =>
            events.UpdateAsync(stale! with { Title = "Écrasement" }));
        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.NotNull(reloaded!.WatchlistCleanedAt);
        Assert.Equal("Nettoyage", reloaded.Title);
    }

    [Fact]
    public async Task EventMarkChanged_IncrementsTheWriteSequence()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Changed"));

        await events.MarkChangedAsync(created.Id);
        await events.MarkChangedAsync(created.Id);

        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.Equal(created.WriteSeq + 2, reloaded!.WriteSeq);
        Assert.Equal(created.Version, reloaded.Version);
    }

    [Fact]
    public async Task EventMarkChanged_OnAMissingEvent_ThrowsNotFound()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();

        await Assert.ThrowsAsync<NotFoundException>(() => events.MarkChangedAsync(ObjectId.GenerateNewId().ToString()));
    }

    [Fact]
    public async Task EventUpdate_IncrementsTheWriteSequence_AndNeverRewindsIt()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Seq"));
        var read = await events.GetBySlugAsync(created.Slug);

        await events.MarkChangedAsync(created.Id);
        await events.UpdateAsync(read! with { Title = "Seq 2" });

        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.Equal("Seq 2", reloaded!.Title);
        Assert.Equal(read.WriteSeq + 2, reloaded.WriteSeq);
    }

    [Fact]
    public async Task EventTargetedUpdates_IncrementTheWriteSequence()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Targeted") with { CreatorUserId = ObjectId.GenerateNewId().ToString() });

        Assert.True(await events.MarkWatchlistCleanedAsync(created.Id, Now.AddHours(1)));
        var afterCleanup = await events.GetBySlugAsync(created.Slug);
        Assert.Equal(1, await events.AnonymizeCreatorAsync(created.CreatorUserId!));
        var afterAnonymize = await events.GetBySlugAsync(created.Slug);

        Assert.Equal(created.WriteSeq + 1, afterCleanup!.WriteSeq);
        Assert.Equal(created.WriteSeq + 2, afterAnonymize!.WriteSeq);
    }

    [Fact]
    public async Task ForgetUser_TakesTheUserOutOfTheRemovalAndCoHostLists_AndBumpsTheWriteSequence()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var gone = ObjectId.GenerateNewId().ToString();
        var kept = ObjectId.GenerateNewId().ToString();
        var created = await events.AddAsync(NewEvent("Retraits") with { RemovedUserIds = [kept, gone] });
        var coHosted = await events.AddAsync(NewEvent("Co-hôtes") with { CoHostUserIds = [gone, kept] });

        Assert.Equal(2, await events.ForgetUserAsync(gone));
        var reloaded = await events.GetBySlugAsync(created.Slug);
        var reloadedCoHosted = await events.GetBySlugAsync(coHosted.Slug);

        Assert.Equal([kept], reloaded!.RemovedUserIds);
        Assert.Equal(created.WriteSeq + 1, reloaded.WriteSeq);
        Assert.Equal([kept], reloadedCoHosted!.CoHostUserIds);
        Assert.Equal(coHosted.WriteSeq + 1, reloadedCoHosted.WriteSeq);
    }

    [Fact]
    public async Task EventUpdate_OnAMissingEvent_ThrowsNotFound()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var ghost = NewEvent("Fantôme") with { Id = "64f000000000000000000001" };

        await Assert.ThrowsAsync<NotFoundException>(() => events.UpdateAsync(ghost));
    }

    [Fact]
    public async Task UnconfirmedPasswordlessUsers_LeaveOutConfirmedAndPasswordAccounts()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var passwordless = await users.AddAsync(NewUser("vouched"));
        var confirmed = await users.AddAsync(NewUser("confirmed") with { EmailVerifiedAt = Now });
        var withPassword = await users.AddAsync(NewUser("password") with { PasswordHash = "hash" });

        var ids = (await users.ListUnconfirmedPasswordlessAsync()).Select(u => u.Id).ToList();

        Assert.Contains(passwordless.Id, ids);
        Assert.DoesNotContain(confirmed.Id, ids);
        Assert.DoesNotContain(withPassword.Id, ids);
    }

    [Fact]
    public async Task UnconfirmedUsers_LeaveOutConfirmedAccountsAndGuests()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var waiting = await users.AddAsync(NewUser("waiting") with { PasswordHash = "hash" });
        var confirmed = await users.AddAsync(NewUser("waitingnomore") with { PasswordHash = "hash", EmailVerifiedAt = Now });
        var guest = await users.AddAsync(NewUser("waitingguest") with { GuestExpiresAt = Now.AddDays(30) });

        var ids = (await users.ListUnconfirmedAsync()).Select(u => u.Id).ToList();

        Assert.Contains(waiting.Id, ids);
        Assert.DoesNotContain(confirmed.Id, ids);
        Assert.DoesNotContain(guest.Id, ids);
    }

    [Fact]
    public async Task UnconfirmedUsersWithAnIdentity_LeaveOutConfirmedAndUnlinkedAccounts()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        IReadOnlyList<LinkedIdentity> google =
            [new LinkedIdentity { Provider = "google", Subject = ObjectId.GenerateNewId().ToString(), Email = "linked@gmail.com", LinkedAt = Now }];
        var linked = await users.AddAsync(NewUser("linked") with { PasswordHash = "hash", Identities = google });
        var confirmed = await users.AddAsync(NewUser("linkedconfirmed") with
        {
            Identities = [google[0] with { Subject = ObjectId.GenerateNewId().ToString() }],
            EmailVerifiedAt = Now
        });
        var unlinked = await users.AddAsync(NewUser("unlinked") with { PasswordHash = "hash" });

        var ids = (await users.ListUnconfirmedWithIdentityAsync()).Select(u => u.Id).ToList();

        Assert.Contains(linked.Id, ids);
        Assert.DoesNotContain(confirmed.Id, ids);
        Assert.DoesNotContain(unlinked.Id, ids);
    }

    [Fact]
    public async Task UserUpdate_KeepsTheUnlinkedIdentities()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("unlink"));
        var unlinkedAt = new DateTimeOffset(2026, 9, 20, 8, 30, 0, TimeSpan.Zero);

        await users.UpdateAsync(created with
        {
            UnlinkedIdentities = [new UnlinkedIdentity { Provider = "github", Subject = "gh-42", UnlinkedAt = unlinkedAt }]
        });

        var reloaded = await users.GetByIdAsync(created.Id);
        var unlinked = Assert.Single(reloaded!.UnlinkedIdentities);
        Assert.Equal(("github", "gh-42", unlinkedAt), (unlinked.Provider, unlinked.Subject, unlinked.UnlinkedAt));
    }

    [Fact]
    public async Task UserUpdate_WithAStaleCopy_ThrowsConflictAndKeepsTheFirstWrite()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("stale"));
        var copyA = await users.GetByIdAsync(created.Id);
        var copyB = await users.GetByIdAsync(created.Id);

        var savedA = await users.UpdateAsync(copyA! with { Bio = "A" });
        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            users.UpdateAsync(copyB! with { Bio = "B" }));

        Assert.Equal("concurrent_update", ex.Reason);
        Assert.Equal(created.Version + 1, savedA.Version);
        var reloaded = await users.GetByIdAsync(created.Id);
        Assert.Equal("A", reloaded!.Bio);
    }

    [Fact]
    public async Task UserUpdate_AfterMarkSupporter_ThrowsConflictForTheStaleCopy()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("supporter"));
        var stale = await users.GetByIdAsync(created.Id);

        Assert.True(await users.MarkSupporterAsync(created.Id, Now));

        await Assert.ThrowsAsync<ConflictException>(() =>
            users.UpdateAsync(stale! with { Bio = "Écrasement" }));
        var reloaded = await users.GetByIdAsync(created.Id);
        Assert.NotNull(reloaded!.SupporterSince);
    }

    private const int RaceRounds = 40;
    private const int RacersPerRound = 6;

    private static async Task<int> CountWinnersOfARaceAsync(Func<int, Task> update)
    {
        using var startingLine = new Barrier(RacersPerRound);
        async Task<bool> AttemptAsync(int racer)
        {
            try
            {
                await update(racer);
                return true;
            }
            catch (ConflictException ex) when (ex.Reason == ErrorCodes.ConcurrentUpdate)
            {
                return false;
            }
        }

        var outcomes = await Task.WhenAll(Enumerable.Range(0, RacersPerRound).Select(racer =>
            Task.Factory.StartNew(
                () =>
                {
                    startingLine.SignalAndWait();
                    return AttemptAsync(racer);
                },
                CancellationToken.None,
                TaskCreationOptions.LongRunning,
                TaskScheduler.Default).Unwrap()));
        return outcomes.Count(won => won);
    }

    [Fact]
    public async Task EventUpdate_RacingCopiesOfTheSameVersion_LetExactlyOneWin()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var winnersPerRound = new List<int>();

        for (var round = 0; round < RaceRounds; round++)
        {
            var created = await events.AddAsync(NewEvent($"Race {round}"));
            winnersPerRound.Add(await CountWinnersOfARaceAsync(racer =>
                events.UpdateAsync(created with { Title = $"Racer {racer}" })));
            Assert.Equal(created.Version + 1, (await events.GetBySlugAsync(created.Slug))!.Version);
        }

        Assert.Equal(Enumerable.Repeat(1, RaceRounds), winnersPerRound);
    }

    [Fact]
    public async Task UserUpdate_RacingCopiesOfTheSameVersion_LetExactlyOneWin()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var winnersPerRound = new List<int>();

        for (var round = 0; round < RaceRounds; round++)
        {
            var created = await users.AddAsync(NewUser("race"));
            winnersPerRound.Add(await CountWinnersOfARaceAsync(racer =>
                users.UpdateAsync(created with { Bio = $"Racer {racer}" })));
            Assert.Equal(created.Version + 1, (await users.GetByIdAsync(created.Id))!.Version);
        }

        Assert.Equal(Enumerable.Repeat(1, RaceRounds), winnersPerRound);
    }

    [Fact]
    public async Task ListOpenEventsStartingBetween_ReturnsOnlyOpenEventsInsideTheWindow()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = Guid.NewGuid().ToString("N")[..8];
        var inside = await events.AddAsync(NewEvent("inside-" + marker) with { Date = "2040-03-10", Time = "20:00" });
        await events.AddAsync(NewEvent("before-" + marker) with { Date = "2040-03-01", Time = "20:00" });
        await events.AddAsync(NewEvent("after-" + marker) with { Date = "2040-03-20", Time = "20:00" });
        await events.AddAsync(NewEvent("closed-" + marker) with { Date = "2040-03-10", Time = "20:00", ClosedAt = Now });

        var found = await events.ListOpenEventsStartingBetweenAsync(
            new DateTimeOffset(2040, 3, 5, 0, 0, 0, TimeSpan.Zero),
            new DateTimeOffset(2040, 3, 15, 0, 0, 0, TimeSpan.Zero));

        var mine = found.Where(e => e.Title.EndsWith(marker, StringComparison.Ordinal)).ToList();
        Assert.Equal([inside.Id], mine.Select(e => e.Id));
    }

    [Fact]
    public async Task ListAwaitingWatchlistCleanup_ReturnsFinishedEventsWithAWinnerNotYetCleaned()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = Guid.NewGuid().ToString("N")[..8];
        var winners = new[] { new EventWinner { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = Now } };
        var closed = await events.AddAsync(NewEvent("closed-" + marker) with { Winners = winners, ClosedAt = Now });
        var autoClosed = await events.AddAsync(NewEvent("auto-" + marker) with { Winners = winners, Date = "2020-01-01" });
        var endedThreeHoursAgo = await events.AddAsync(NewEvent("ended-" + marker) with { Winners = winners, Date = "2026-09-15", Time = "11:00" });
        await events.AddAsync(NewEvent("live-" + marker) with { Winners = winners, Date = "2026-09-15", Time = "13:00" });
        var cleaned = await events.AddAsync(NewEvent("cleaned-" + marker) with { Winners = winners, ClosedAt = Now });
        Assert.True(await events.MarkWatchlistCleanedAsync(cleaned.Id, Now));
        await events.AddAsync(NewEvent("no-winner-" + marker) with { ClosedAt = Now });
        await events.AddAsync(NewEvent("upcoming-" + marker) with { Winners = winners, Date = "2040-01-01" });

        var found = await events.ListAwaitingWatchlistCleanupAsync(Now, 1000);

        var mine = found.Where(e => e.Title.EndsWith(marker, StringComparison.Ordinal)).Select(e => e.Id).ToHashSet();
        HashSet<string> expected = [closed.Id, autoClosed.Id, endedThreeHoursAgo.Id];
        Assert.Equal(expected, mine);
    }

    [Fact]
    public async Task FinishedNightQueries_WaitForTheLongestFilmToEnd()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = Guid.NewGuid().ToString("N")[..8];
        var groupId = ObjectId.GenerateNewId().ToString();
        EventWinner Lasting(int? runtimeMinutes) =>
            new() { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = Now.AddDays(-1), RuntimeMinutes = runtimeMinutes };
        Event StartedThreeHoursAgo(string title, params EventWinner[] winners) =>
            NewEvent(title + "-" + marker) with { GroupId = groupId, Date = "2026-09-15", Time = "11:00", Winners = winners };
        var shortFilm = await events.AddAsync(StartedThreeHoursAgo("short", Lasting(95)));
        var longFilmOver = await events.AddAsync(StartedThreeHoursAgo("long-over", Lasting(170)));
        var unknownRuntime = await events.AddAsync(StartedThreeHoursAgo("unknown", Lasting(null)));
        await events.AddAsync(StartedThreeHoursAgo("long-playing", Lasting(200)));
        await events.AddAsync(StartedThreeHoursAgo("double-bill", Lasting(95), Lasting(200)) with { Config = new EventConfig { WinnerCount = 2 } });

        var awaitingCleanup = await events.ListAwaitingWatchlistCleanupAsync(Now, 1000);
        var held = await events.ListLatestHeldByGroupIdAsync(groupId, Now, 100);

        HashSet<string> expected = [shortFilm.Id, longFilmOver.Id, unknownRuntime.Id];
        Assert.Equal(expected, awaitingCleanup.Where(e => e.Title.EndsWith(marker, StringComparison.Ordinal)).Select(e => e.Id).ToHashSet());
        Assert.Equal(expected, held.Select(night => night.Id).ToHashSet());
    }

    [Fact]
    public async Task ListAwaitingWatchlistCleanup_NightWithADrawLeft_WaitsForItsLastDrawOrItsEnd()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = Guid.NewGuid().ToString("N")[..8];
        var twoWinners = new EventConfig { WinnerCount = 2 };
        EventWinner Pick() => new() { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = Now };
        await events.AddAsync(NewEvent("one-of-two-" + marker) with { Config = twoWinners, Winners = [Pick()], Date = "2026-09-15", Time = "11:00" });
        var bothDrawn = await events.AddAsync(NewEvent("two-of-two-" + marker) with { Config = twoWinners, Winners = [Pick(), Pick()], Date = "2026-09-15", Time = "11:00" });
        var autoClosed = await events.AddAsync(NewEvent("auto-" + marker) with { Config = twoWinners, Winners = [Pick()], Date = "2020-01-01" });
        var closed = await events.AddAsync(NewEvent("closed-" + marker) with { Config = twoWinners, Winners = [Pick()], Date = "2026-09-15", Time = "11:00", ClosedAt = Now });

        var found = await events.ListAwaitingWatchlistCleanupAsync(Now, 1000);

        var mine = found.Where(e => e.Title.EndsWith(marker, StringComparison.Ordinal)).Select(e => e.Id).ToHashSet();
        HashSet<string> expected = [bothDrawn.Id, autoClosed.Id, closed.Id];
        Assert.Equal(expected, mine);
    }

    [Fact]
    public async Task ListOpenWithUnannouncedWheelPick_KeepsTheNightsOwingAnAnnouncement_HoweverFarAhead()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = Guid.NewGuid().ToString("N")[..8];
        var wheel = new EventWinner { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = Now };
        var laterWheel = new EventWinner { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = Now.AddHours(1) };
        var laterManual = new EventWinner { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Manual, PickedAt = Now.AddHours(1) };
        var announcedInBetween = Now.AddMinutes(30);
        var farAhead = await events.AddAsync(NewEvent("far-" + marker) with { Winners = [wheel], Date = "2040-01-01" });
        var secondPick = await events.AddAsync(NewEvent("second-" + marker) with { Winners = [wheel, laterWheel], WinnerAnnouncedAt = announcedInBetween });
        await events.AddAsync(NewEvent("announced-" + marker) with { Winners = [wheel], WinnerAnnouncedAt = announcedInBetween });
        await events.AddAsync(NewEvent("manual-after-" + marker) with { Winners = [wheel, laterManual], WinnerAnnouncedAt = announcedInBetween });
        await events.AddAsync(NewEvent("manual-" + marker) with { Winners = [laterManual] });
        await events.AddAsync(NewEvent("no-winner-" + marker));
        await events.AddAsync(NewEvent("closed-" + marker) with { Winners = [wheel], ClosedAt = Now });
        await events.AddAsync(NewEvent("started-too-long-ago-" + marker) with { Winners = [wheel], Date = "2020-01-01" });

        var found = await events.ListOpenWithUnannouncedWheelPickAsync(Now.AddDays(-8));

        var mine = found.Where(e => e.Title.EndsWith(marker, StringComparison.Ordinal)).Select(e => e.Id).ToHashSet();
        HashSet<string> expected = [farAhead.Id, secondPick.Id];
        Assert.Equal(expected, mine);
    }

    [Fact]
    public async Task ListWithWinnerEndingBetween_KeepsTheNightsWhoseFilmEndedInTheWindow()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var marker = Guid.NewGuid().ToString("N")[..8];
        static EventWinner Drawn(DateTimeOffset pickedAt, int? runtimeMinutes = null) =>
            new() { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = pickedAt, RuntimeMinutes = runtimeMinutes };
        var from = new DateTimeOffset(2041, 3, 3, 9, 0, 0, TimeSpan.Zero);
        var to = new DateTimeOffset(2041, 3, 10, 9, 0, 0, TimeSpan.Zero);
        var endedYesterday = await events.AddAsync(NewEvent("yesterday-" + marker) with
        {
            Date = "2041-03-09",
            Time = "20:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 9, 19, 30, 0, TimeSpan.Zero))]
        });
        var longFilmEnded = await events.AddAsync(NewEvent("long-ended-" + marker) with
        {
            Date = "2041-03-10",
            Time = "03:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 9, 12, 0, 0, TimeSpan.Zero), 300)]
        });
        var drawnLate = await events.AddAsync(NewEvent("drawn-late-" + marker) with
        {
            Date = "2041-02-20",
            Time = "20:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 8, 12, 0, 0, TimeSpan.Zero))]
        });
        var closedEarly = await events.AddAsync(NewEvent("closed-early-" + marker) with
        {
            Date = "2041-03-05",
            Time = "20:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 5, 19, 0, 0, TimeSpan.Zero), 169)],
            ClosedAt = new DateTimeOffset(2041, 3, 5, 19, 30, 0, TimeSpan.Zero)
        });
        await events.AddAsync(NewEvent("long-playing-" + marker) with
        {
            Date = "2041-03-10",
            Time = "06:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 9, 12, 0, 0, TimeSpan.Zero), 300)]
        });
        await events.AddAsync(NewEvent("too-long-ago-" + marker) with
        {
            Date = "2041-03-01",
            Time = "20:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 1, 19, 0, 0, TimeSpan.Zero))]
        });
        await events.AddAsync(NewEvent("upcoming-" + marker) with
        {
            Date = "2041-03-20",
            Time = "20:00",
            Winners = [Drawn(new DateTimeOffset(2041, 3, 9, 12, 0, 0, TimeSpan.Zero))]
        });
        await events.AddAsync(NewEvent("no-winner-" + marker) with { Date = "2041-03-09" });

        var found = await events.ListWithWinnerEndingBetweenAsync(from, to);

        var mine = found.Where(e => e.Title.EndsWith(marker, StringComparison.Ordinal)).Select(e => e.Id).ToHashSet();
        HashSet<string> expected = [endedYesterday.Id, longFilmEnded.Id, drawnLate.Id, closedEarly.Id];
        Assert.Equal(expected, mine);
    }

    [Fact]
    public async Task WinnerRuntime_SurvivesTheRoundTrip()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var winner = new EventWinner { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Manual, PickedAt = Now, RuntimeMinutes = 169 };
        var unknownRuntime = winner with { MovieId = ObjectId.GenerateNewId().ToString(), RuntimeMinutes = null };

        var added = await events.AddAsync(NewEvent("runtime") with { Winners = [winner, unknownRuntime] });
        var read = await events.GetBySlugAsync(added.Slug);

        Assert.NotNull(read);
        Assert.Equal([169, null], read.Winners.Select(w => w.RuntimeMinutes));
    }

    [Fact]
    public async Task ListAllByCreatorUserId_ReturnsEveryCreatedEvent_EvenBeyondTwoHundred()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var creator = MongoDB.Bson.ObjectId.GenerateNewId().ToString();
        for (var i = 0; i < 205; i++)
            await events.AddAsync(NewEvent($"Soirée {i}") with { CreatorUserId = creator });

        var all = await events.ListAllByCreatorUserIdAsync(creator);

        Assert.Equal(205, all.Count);
    }

    [Fact]
    public async Task ListIdsByCreatorUserId_ReturnsTheIdsOfThatCreatorOnly()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var creator = ObjectId.GenerateNewId().ToString();
        var first = await events.AddAsync(NewEvent("Soirée A") with { CreatorUserId = creator });
        var second = await events.AddAsync(NewEvent("Soirée B") with { CreatorUserId = creator });
        await events.AddAsync(NewEvent("Soirée d'un autre") with { CreatorUserId = ObjectId.GenerateNewId().ToString() });

        var ids = await events.ListIdsByCreatorUserIdAsync(creator);

        Assert.Equal(new[] { first.Id, second.Id }.Order(StringComparer.Ordinal), ids.Order(StringComparer.Ordinal));
        Assert.Empty(await events.ListIdsByCreatorUserIdAsync(" "));
    }

    [Fact]
    public async Task ListSeenMarksByEventAndMovieIds_KeepsTheGivenMoviesOfTheGivenNights()
    {
        using var scope = _factory.Services.CreateScope();
        var seenMarks = scope.ServiceProvider.GetRequiredService<ISeenMarkRepository>();
        var night = ObjectId.GenerateNewId().ToString();
        var otherNight = ObjectId.GenerateNewId().ToString();
        var unlistedNight = ObjectId.GenerateNewId().ToString();
        var film = ObjectId.GenerateNewId().ToString();
        var filmAgain = ObjectId.GenerateNewId().ToString();
        var otherFilm = ObjectId.GenerateNewId().ToString();
        var viewer = ObjectId.GenerateNewId().ToString();
        var otherViewer = ObjectId.GenerateNewId().ToString();
        var seen = await seenMarks.AddAsync(new SeenMark { EventId = night, MovieId = film, ParticipantId = viewer });
        var seenAgain = await seenMarks.AddAsync(new SeenMark { EventId = otherNight, MovieId = filmAgain, ParticipantId = otherViewer });
        await seenMarks.AddAsync(new SeenMark { EventId = night, MovieId = otherFilm, ParticipantId = viewer });
        await seenMarks.AddAsync(new SeenMark { EventId = unlistedNight, MovieId = film, ParticipantId = otherViewer });

        var marks = await seenMarks.ListByEventAndMovieIdsAsync([night, otherNight], [film, filmAgain]);

        Assert.Equal(
            new[] { seen.Id, seenAgain.Id }.Order(StringComparer.Ordinal),
            marks.Select(mark => mark.Id).Order(StringComparer.Ordinal));
        Assert.Empty(await seenMarks.ListByEventAndMovieIdsAsync([], [film]));
        Assert.Empty(await seenMarks.ListByEventAndMovieIdsAsync([night], []));
    }

    [Fact]
    public async Task MovieReactions_AreOnePerKindAndPerson_AndPurgeByMovieParticipantOrNight()
    {
        using var scope = _factory.Services.CreateScope();
        var reactions = scope.ServiceProvider.GetRequiredService<IMovieReactionRepository>();
        var night = ObjectId.GenerateNewId().ToString();
        var otherNight = ObjectId.GenerateNewId().ToString();
        var film = ObjectId.GenerateNewId().ToString();
        var otherFilm = ObjectId.GenerateNewId().ToString();
        var lea = ObjectId.GenerateNewId().ToString();
        var hugo = ObjectId.GenerateNewId().ToString();
        MovieReaction Reaction(string evt, string movie, string participant, MovieReactionKind kind) =>
            new() { EventId = evt, MovieId = movie, ParticipantId = participant, Reaction = kind };

        var first = await reactions.AddAsync(Reaction(night, film, lea, MovieReactionKind.Fire));
        var again = await reactions.AddAsync(Reaction(night, film, lea, MovieReactionKind.Fire));
        await reactions.AddAsync(Reaction(night, film, lea, MovieReactionKind.Scared));
        await reactions.AddAsync(Reaction(night, film, hugo, MovieReactionKind.Fire));
        await reactions.AddAsync(Reaction(night, otherFilm, hugo, MovieReactionKind.Bored));
        await reactions.AddAsync(Reaction(otherNight, film, lea, MovieReactionKind.Love));

        Assert.Equal(first.Id, again.Id);
        var onFilm = await reactions.ListByEventAndMovieIdsAsync(night, [film]);
        Assert.Equal(
            ["Fire", "Fire", "Scared"],
            onFilm.Select(r => r.Reaction.ToString()).Order(StringComparer.Ordinal));
        Assert.Equal(3, (await reactions.ListByParticipantIdsAsync([lea])).Count);

        Assert.True(await reactions.DeleteAsync(night, film, lea, MovieReactionKind.Scared));
        Assert.False(await reactions.DeleteAsync(night, film, lea, MovieReactionKind.Scared));
        Assert.Equal(1, await reactions.DeleteByMovieIdsAsync(night, [otherFilm]));
        await reactions.DeleteByEventAndParticipantAsync(night, hugo);
        Assert.Equal([lea], (await reactions.ListByEventAndMovieIdsAsync(night, [film, otherFilm])).Select(r => r.ParticipantId));
        Assert.Equal(1, await reactions.DeleteByEventIdAsync(night));
        Assert.Empty(await reactions.ListByEventAndMovieIdsAsync(night, [film, otherFilm]));
        Assert.Single(await reactions.ListByEventAndMovieIdsAsync(otherNight, [film]));
        Assert.Empty(await reactions.ListByEventAndMovieIdsAsync(night, []));
    }

    [Fact]
    public async Task MarkRatingPrompted_IsReadBackWithTheParticipationOnly()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var participants = scope.ServiceProvider.GetRequiredService<IParticipantRepository>();
        var evt = await events.AddAsync(NewEvent("Prompted"));
        var otherNight = await events.AddAsync(NewEvent("Other"));
        var userId = ObjectId.GenerateNewId().ToString();
        var prompted = await participants.AddAsync(new Participant { EventId = evt.Id, Pseudo = "Léa", UserId = userId, CreatedAt = Now, UpdatedAt = Now });
        var neighbour = await participants.AddAsync(new Participant { EventId = evt.Id, Pseudo = "Hugo", CreatedAt = Now, UpdatedAt = Now });

        Assert.True(await participants.MarkRatingPromptedAsync(prompted.Id, evt.Id, Now.AddHours(3)));
        Assert.False(await participants.MarkRatingPromptedAsync(prompted.Id, otherNight.Id, Now.AddHours(4)));

        var read = await participants.FindByEventAndUserIdAsync(evt.Id, userId);
        Assert.Equal(Now.AddHours(3), read?.RatingPromptedAt);
        Assert.Null((await participants.FindByIdAndEventIdAsync(neighbour.Id, evt.Id))?.RatingPromptedAt);
    }

    [Fact]
    public async Task CascadeDeletes_OnlyRemoveTheListedMovies()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var participants = scope.ServiceProvider.GetRequiredService<IParticipantRepository>();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var votes = scope.ServiceProvider.GetRequiredService<IVoteRepository>();
        var seenMarks = scope.ServiceProvider.GetRequiredService<ISeenMarkRepository>();

        var evt = await events.AddAsync(NewEvent("Cascade"));
        var participant = await participants.AddAsync(new Participant
        {
            Id = string.Empty,
            EventId = evt.Id,
            Pseudo = "Alice",
            CreatedAt = Now,
            UpdatedAt = Now
        });
        var kept = await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 1, "Gardé"));
        var removedA = await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 2, "Retiré A"));
        var removedB = await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 3, "Retiré B"));
        foreach (var movie in new[] { kept, removedA, removedB })
        {
            await votes.UpsertAsync(new Vote { EventId = evt.Id, MovieId = movie.Id, ParticipantId = participant.Id, Value = 1 });
            await seenMarks.AddAsync(new SeenMark { EventId = evt.Id, MovieId = movie.Id, ParticipantId = participant.Id, CreatedAt = Now, UpdatedAt = Now });
        }
        string[] removedIds = [removedA.Id, removedB.Id];

        Assert.Equal(2, await votes.DeleteByMovieIdsAsync(removedIds));
        Assert.Equal(2, await seenMarks.DeleteByMovieIdsAsync(evt.Id, removedIds));
        Assert.Equal(2, await movies.DeleteByIdsAsync(removedIds));

        var remaining = await movies.ListByEventIdAsync(evt.Id);
        Assert.Equal([kept.Id], remaining.Select(m => m.Id));
        var remainingVotes = await votes.GetParticipantVotesByEventAsync(evt.Id, participant.Id);
        Assert.Equal([kept.Id], remainingVotes.Keys);
        var remainingSeen = await seenMarks.AggregateByMovieIdsAsync(evt.Id, [kept.Id, removedA.Id, removedB.Id]);
        Assert.Equal([kept.Id], remainingSeen.Keys);
        Assert.Equal(0, await votes.DeleteByMovieIdsAsync([]));
    }

    private static async Task<(Event Event, Participant Participant)> NewEventWithParticipantAsync(IServiceProvider services, string title)
    {
        var evt = await services.GetRequiredService<IEventRepository>().AddAsync(NewEvent(title));
        var participant = await services.GetRequiredService<IParticipantRepository>().AddAsync(new Participant
        {
            Id = string.Empty,
            EventId = evt.Id,
            Pseudo = "Alice",
            UserId = ObjectId.GenerateNewId().ToString(),
            CreatedAt = Now,
            UpdatedAt = Now
        });
        return (evt, participant);
    }

    [Fact]
    public async Task MovieInsert_SameTitleProposedTwiceInAnEvent_IsRefusedAsAlreadyProposed()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Doublon");
        await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 603, "Matrix"));

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            movies.InsertAsync(NewMovie(evt.Id, participant.Id, 603, "Matrix")));

        Assert.Equal(ErrorCodes.MovieAlreadyProposed, ex.Reason);
    }

    [Fact]
    public async Task MoviesOfATitle_AreListedFromTheGivenNightsOnly_AndOnlyForThatMediaType()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var tmdbId = Random.Shared.Next(40_000_000, 50_000_000);
        var (first, firstParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Première");
        var (second, secondParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Seconde");
        var (elsewhere, elsewhereParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Ailleurs");
        var inFirst = await movies.InsertAsync(NewMovie(first.Id, firstParticipant.Id, tmdbId, "Le film"));
        await movies.InsertAsync(NewMovie(first.Id, firstParticipant.Id, tmdbId + 1, "Un autre"));
        var inSecond = await movies.InsertAsync(NewMovie(second.Id, secondParticipant.Id, tmdbId, "Le film"));
        await movies.InsertAsync(NewMovie(second.Id, secondParticipant.Id, tmdbId, "La série") with { MediaType = MovieMediaType.Tv });
        await movies.InsertAsync(NewMovie(elsewhere.Id, elsewhereParticipant.Id, tmdbId, "Le film"));

        var listed = await movies.ListByEventIdsAndTmdbIdAsync([first.Id, second.Id], tmdbId, MovieMediaType.Movie);

        Assert.Equal(new[] { inFirst.Id, inSecond.Id }.Order(), listed.Select(movie => movie.Id).Order());
        Assert.All(listed, movie => Assert.Equal(MovieMediaType.Movie, movie.MediaType));
        Assert.Empty(await movies.ListByEventIdsAndTmdbIdAsync([], tmdbId, MovieMediaType.Movie));
        var series = Assert.Single(await movies.ListByEventIdsAndTmdbIdAsync([first.Id, second.Id], tmdbId, MovieMediaType.Tv));
        Assert.Equal("La série", series.Title);
    }

    [Fact]
    public async Task MoviesOfATitle_IncludeAFilmStoredBeforeSeriesSupport()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var tmdbId = Random.Shared.Next(50_000_000, 60_000_000);
        var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Legacy");
        var legacy = await movies.InsertAsync(NewMovie(evt.Id, participant.Id, tmdbId, "Legacy film"));
        await UnsetRawFieldAsync("movies", legacy.Id, "mediaType");
        var (seriesEvent, seriesParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Legacy series");
        var series = await movies.InsertAsync(
            NewMovie(seriesEvent.Id, seriesParticipant.Id, tmdbId, "Legacy series") with { MediaType = MovieMediaType.Tv });
        await SetRawFieldAsync("movies", series.Id, "mediaType", " TV ");

        var films = await movies.ListByEventIdsAndTmdbIdAsync([evt.Id, seriesEvent.Id], tmdbId, MovieMediaType.Movie);
        var seriesList = await movies.ListByEventIdsAndTmdbIdAsync([evt.Id, seriesEvent.Id], tmdbId, MovieMediaType.Tv);

        Assert.Equal(legacy.Id, Assert.Single(films).Id);
        Assert.Equal(series.Id, Assert.Single(seriesList).Id);
    }

    [Fact]
    public async Task MostProposed_CountsAFilmStoredBeforeSeriesSupportWithTheSameFilm()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var tmdbId = Random.Shared.Next(10_000_000, 20_000_000);
        var (legacyEvent, legacyParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Legacy");
        var (currentEvent, currentParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Current");
        var legacy = await movies.InsertAsync(NewMovie(legacyEvent.Id, legacyParticipant.Id, tmdbId, "Legacy film"));
        await UnsetRawFieldAsync("movies", legacy.Id, "mediaType");
        await movies.InsertAsync(NewMovie(currentEvent.Id, currentParticipant.Id, tmdbId, "Legacy film"));

        var ranking = await movies.ListMostProposedAsync(2, Now.AddYears(-1), 1000);

        var row = Assert.Single(ranking, r => r.TmdbId == tmdbId);
        Assert.Equal(MovieMediaType.Movie, row.MediaType);
        Assert.Equal(2, row.EventCount);
    }

    [Fact]
    public async Task MostProposed_RanksASeriesStoredWithALegacyMediaTypeAsTheSeriesItIsReadAs()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var tmdbId = Random.Shared.Next(30_000_000, 40_000_000);
        var (filmEvent, filmParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Film");
        await movies.InsertAsync(NewMovie(filmEvent.Id, filmParticipant.Id, tmdbId, "Homonyme"));
        var legacySeries = new List<Movie>();
        foreach (var legacyMediaType in new[] { "TV", " tv " })
        {
            var (seriesEvent, seriesParticipant) = await NewEventWithParticipantAsync(scope.ServiceProvider, legacyMediaType);
            var series = await movies.InsertAsync(
                NewMovie(seriesEvent.Id, seriesParticipant.Id, tmdbId, "Homonyme") with { MediaType = MovieMediaType.Tv });
            await SetRawFieldAsync("movies", series.Id, "mediaType", legacyMediaType);
            legacySeries.Add(series);
        }

        var ranking = await movies.ListMostProposedAsync(1, Now.AddYears(-1), 1000);

        var rows = ranking.Where(r => r.TmdbId == tmdbId).ToList();
        Assert.Equal(2, rows.Single(r => r.MediaType == MovieMediaType.Tv).EventCount);
        Assert.Equal(1, rows.Single(r => r.MediaType == MovieMediaType.Movie).EventCount);
        foreach (var series in legacySeries)
            Assert.Equal(MovieMediaType.Tv, (await movies.GetByIdAsync(series.Id))!.MediaType);
    }

    [Fact]
    public async Task MostProposed_BreaksEventCountTiesByTmdbId()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var lowerTmdbId = Random.Shared.Next(20_000_000, 30_000_000);
        int[] insertionOrder = [lowerTmdbId + 2, lowerTmdbId, lowerTmdbId + 1];
        for (var round = 0; round < 2; round++)
        {
            var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, $"Tie {round}");
            foreach (var tmdbId in insertionOrder)
                await movies.InsertAsync(NewMovie(evt.Id, participant.Id, tmdbId, $"Film {tmdbId}"));
        }

        var ranking = await movies.ListMostProposedAsync(2, Now.AddYears(-1), 1000);

        Assert.Equal(
            [lowerTmdbId, lowerTmdbId + 1, lowerTmdbId + 2],
            ranking.Where(r => insertionOrder.Contains(r.TmdbId)).Select(r => r.TmdbId));
    }

    [Fact]
    public async Task MostProposed_CountsOnlyProposalsMadeSinceTheGivenDate()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var recentTmdbId = Random.Shared.Next(40_000_000, 50_000_000);
        var staleTmdbId = recentTmdbId + 1;
        var since = Now.AddMonths(-6);
        DateTimeOffset[] recentDates = [since.AddDays(-1), since, since.AddDays(3)];
        DateTimeOffset[] staleDates = [since.AddDays(-40), since.AddSeconds(-1), since.AddDays(5)];
        for (var round = 0; round < recentDates.Length; round++)
        {
            var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, $"Window {round}");
            await movies.InsertAsync(NewMovie(evt.Id, participant.Id, recentTmdbId, "Recent") with { CreatedAt = recentDates[round] });
            await movies.InsertAsync(NewMovie(evt.Id, participant.Id, staleTmdbId, "Stale") with { CreatedAt = staleDates[round] });
        }

        var ranking = await movies.ListMostProposedAsync(2, since, 1000);

        Assert.Equal(2, Assert.Single(ranking, r => r.TmdbId == recentTmdbId).EventCount);
        Assert.DoesNotContain(ranking, r => r.TmdbId == staleTmdbId);
    }

    [Fact]
    public async Task MovieInsert_SeriesSharingTheTmdbIdOfAProposedMovie_IsAccepted()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Film et série");
        await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 1399, "Un film"));

        await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 1399, "Une série") with { MediaType = MovieMediaType.Tv });

        Assert.Equal(2, await movies.CountByEventIdAsync(evt.Id));
    }

    [Fact]
    public async Task VoteUpsert_ParallelIdenticalVotes_AllSucceedAndStoreOneVote()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var votes = scope.ServiceProvider.GetRequiredService<IVoteRepository>();
        var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Votes");
        var movie = await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 27205, "Inception"));
        var vote = new Vote { EventId = evt.Id, MovieId = movie.Id, ParticipantId = participant.Id, Value = 1, CreatedAt = Now, UpdatedAt = Now };

        await Task.WhenAll(Enumerable.Range(0, 8).Select(_ => votes.UpsertAsync(vote)));

        Assert.Single(await votes.ListByParticipantIdsAsync([participant.Id]));
    }

    [Fact]
    public async Task ParticipantAdd_SamePseudoInTheEvent_IsRefusedAsASamePseudoConflict()
    {
        using var scope = _factory.Services.CreateScope();
        var participants = scope.ServiceProvider.GetRequiredService<IParticipantRepository>();
        var (evt, _) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Homonymes");

        var ex = await Assert.ThrowsAsync<ParticipantConflictException>(() => participants.AddAsync(new Participant
        {
            Id = string.Empty,
            EventId = evt.Id,
            Pseudo = "Alice",
            UserId = ObjectId.GenerateNewId().ToString(),
            CreatedAt = Now,
            UpdatedAt = Now
        }));

        Assert.Equal(ParticipantCollision.SamePseudo, ex.Collision);
    }

    [Fact]
    public async Task ParticipantAdd_SameAccountInTheEvent_IsRefusedAsASameAccountConflict()
    {
        using var scope = _factory.Services.CreateScope();
        var participants = scope.ServiceProvider.GetRequiredService<IParticipantRepository>();
        var (evt, first) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Double inscription");

        var ex = await Assert.ThrowsAsync<ParticipantConflictException>(() => participants.AddAsync(new Participant
        {
            Id = string.Empty,
            EventId = evt.Id,
            Pseudo = "Alice 2",
            UserId = first.UserId,
            CreatedAt = Now,
            UpdatedAt = Now
        }));

        Assert.Equal(ParticipantCollision.SameAccount, ex.Collision);
    }

    [Fact]
    public async Task LegacyPosterPaths_AreListedThenRewritten()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var watchlist = scope.ServiceProvider.GetRequiredService<IWatchlistRepository>();
        var (evt, participant) = await NewEventWithParticipantAsync(scope.ServiceProvider, "Affiches");
        var legacyPath = "/api/v1/posters/" + new string('c', 64);
        var movie = await movies.InsertAsync(NewMovie(evt.Id, participant.Id, 77, "Ancien") with { PosterPath = legacyPath });
        var userId = ObjectId.GenerateNewId().ToString();
        await watchlist.AddAsync(NewWatchlistItem(userId, 77, 100, 7.0) with { PosterPath = legacyPath });

        Assert.Contains(await movies.ListWithLegacyPosterPathAsync(1000), m => m.Id == movie.Id);
        var item = Assert.Single(await watchlist.ListWithLegacyPosterPathAsync(1000), i => i.UserId == userId);

        await movies.UpdatePosterPathAsync(movie.Id, "/api/v1/posters/tmdb/w500/new.jpg");
        await watchlist.UpdatePosterPathAsync(item.Id, "/api/v1/posters/tmdb/w500/new.jpg");

        Assert.DoesNotContain(await movies.ListWithLegacyPosterPathAsync(1000), m => m.Id == movie.Id);
        Assert.DoesNotContain(await watchlist.ListWithLegacyPosterPathAsync(1000), i => i.UserId == userId);
        Assert.Equal("/api/v1/posters/tmdb/w500/new.jpg", (await movies.GetByIdAsync(movie.Id))!.PosterPath);
    }

    [Fact]
    public async Task EventAdd_SameCreationRequestTwice_IsRefusedAsAReplay()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var creator = ObjectId.GenerateNewId().ToString();
        var first = await events.AddAsync(NewEvent("Rejeu") with { CreatorUserId = creator, CreationRequestId = "req-1" });

        await Assert.ThrowsAsync<EventCreationReplayedException>(() =>
            events.AddAsync(NewEvent("Rejeu") with { CreatorUserId = creator, CreationRequestId = "req-1" }));

        Assert.Equal(first.Id, (await events.FindByCreationRequestAsync(creator, "req-1"))!.Id);
        Assert.Null(await events.FindByCreationRequestAsync(creator, "req-2"));
    }

    [Fact]
    public async Task EventAdd_WithoutCreationRequest_NeverCollides()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var creator = ObjectId.GenerateNewId().ToString();

        await events.AddAsync(NewEvent("Sans clé") with { CreatorUserId = creator });
        await events.AddAsync(NewEvent("Sans clé") with { CreatorUserId = creator });

        Assert.Equal(2, (await events.ListAllByCreatorUserIdAsync(creator)).Count);
    }

    [Fact]
    public async Task NotificationAnonymizeActor_RewritesTheActorOfEveryNotificationItAppearsIn()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var recipient = ObjectId.GenerateNewId().ToString();
        var handle = "gone" + Guid.NewGuid().ToString("N")[..8];
        await notifications.AddAsync(new UserNotification
        {
            UserId = recipient,
            Type = UserNotificationType.NewFollower,
            ActorHandle = handle,
            ActorDisplayName = "Parti",
            ActorAvatarId = "fox",
            CreatedAt = NotifiedAt
        });

        Assert.Equal(1, await notifications.AnonymizeActorAsync(handle, "Compte supprimé"));

        var kept = Assert.Single(await notifications.ListByUserIdAsync(recipient));
        Assert.Null(kept.ActorHandle);
        Assert.Null(kept.ActorAvatarId);
        Assert.Equal("Compte supprimé", kept.ActorDisplayName);
    }

    private static async Task<string> AddActorNotificationAsync(IUserNotificationRepository notifications, string actorHandle)
    {
        var recipient = ObjectId.GenerateNewId().ToString();
        await notifications.AddAsync(new UserNotification
        {
            UserId = recipient,
            Type = UserNotificationType.NewFollower,
            ActorHandle = actorHandle,
            ActorDisplayName = "Acteur",
            ActorAvatarId = "fox",
            CreatedAt = Now
        });
        return recipient;
    }

    [Fact]
    public async Task NotificationRenameActorHandle_PointsEveryNotificationOfThePreviousHandleToTheNewOne()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var previous = "avant" + Guid.NewGuid().ToString("N")[..8];
        var renamed = "apres" + Guid.NewGuid().ToString("N")[..8];
        var unrelatedHandle = "autre" + Guid.NewGuid().ToString("N")[..8];
        var first = await AddActorNotificationAsync(notifications, previous);
        var second = await AddActorNotificationAsync(notifications, previous);
        var unrelated = await AddActorNotificationAsync(notifications, unrelatedHandle);

        Assert.Equal(2, await notifications.RenameActorHandleAsync(previous, renamed));

        Assert.Equal(renamed, Assert.Single(await notifications.ListByUserIdAsync(first)).ActorHandle);
        Assert.Equal(renamed, Assert.Single(await notifications.ListByUserIdAsync(second)).ActorHandle);
        Assert.Equal(unrelatedHandle, Assert.Single(await notifications.ListByUserIdAsync(unrelated)).ActorHandle);
    }

    [Fact]
    public async Task NotificationRead_KeepsWorkingOnAFieldWrittenByANewerApiVersion()
    {
        using var scope = _factory.Services.CreateScope();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var recipient = await AddActorNotificationAsync(notifications, "neuf" + Guid.NewGuid().ToString("N")[..8]);
        var stored = Assert.Single(await notifications.ListByUserIdAsync(recipient));
        await SetRawFieldAsync("user_notifications", stored.Id, "fieldFromANewerVersion", "kept");

        var read = await notifications.ListByUserIdAsync(recipient);

        Assert.Equal(stored.Id, Assert.Single(read).Id);
    }

    private static Movie NewMovie(string eventId, string participantId, int tmdbId, string title) => new()
    {
        Id = string.Empty,
        EventId = eventId,
        ParticipantId = participantId,
        TmdbId = tmdbId,
        Title = title,
        Year = "2020",
        CreatedAt = Now,
        UpdatedAt = Now
    };

    private async Task<BsonDocument> ReadRawAsync(string collection, string id)
    {
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        return await database
            .GetCollection<BsonDocument>(collection)
            .Find(Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(id)))
            .SingleAsync();
    }

    private async Task SetRawFieldAsync(string collection, string id, string field, string value)
    {
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        await database.GetCollection<BsonDocument>(collection).UpdateOneAsync(
            Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(id)),
            Builders<BsonDocument>.Update.Set(field, value));
    }

    private async Task SetRawNullAsync(string collection, string id, string field)
    {
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        await database.GetCollection<BsonDocument>(collection).UpdateOneAsync(
            Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(id)),
            Builders<BsonDocument>.Update.Set(field, BsonNull.Value));
    }

    private async Task UnsetRawFieldAsync(string collection, string id, string field)
    {
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        await database.GetCollection<BsonDocument>(collection).UpdateOneAsync(
            Builders<BsonDocument>.Filter.Eq("_id", ObjectId.Parse(id)),
            Builders<BsonDocument>.Update.Unset(field));
    }

    [Fact]
    public async Task EventUpdate_KeepsTheFieldsWrittenByANewerApiVersion()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Rolled back"));
        await SetRawFieldAsync("events", created.Id, "fieldFromANewerVersion", "kept");

        await events.UpdateAsync(created with { Title = "Rewritten by the older version" });

        var stored = await ReadRawAsync("events", created.Id);
        Assert.Equal("kept", stored["fieldFromANewerVersion"].AsString);
        Assert.Equal("Rewritten by the older version", stored["title"].AsString);
    }

    [Fact]
    public async Task EventUpdate_ClearingAnOptionalField_RemovesItFromTheDocument()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Announced") with { WinnerAnnouncedAt = Now });
        Assert.True((await ReadRawAsync("events", created.Id)).Contains("winnerAnnouncedAt"));

        await events.UpdateAsync(created with { WinnerAnnouncedAt = null });

        var stored = await ReadRawAsync("events", created.Id);
        Assert.False(stored.Contains("winnerAnnouncedAt"));
    }

    [Fact]
    public async Task UserUpdate_KeepsTheFieldsWrittenByANewerApiVersion()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("rollback"));
        await SetRawFieldAsync("users", created.Id, "fieldFromANewerVersion", "kept");

        await users.UpdateAsync(created with { Bio = "Rewritten by the older version" });

        var stored = await ReadRawAsync("users", created.Id);
        Assert.Equal("kept", stored["fieldFromANewerVersion"].AsString);
        Assert.Equal("Rewritten by the older version", stored["bio"].AsString);
    }

    [Fact]
    public async Task UserUpdate_ClearingAnOptionalField_RemovesItFromTheDocument()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("bio") with { Bio = "Written" });
        Assert.True((await ReadRawAsync("users", created.Id)).Contains("bio"));

        await users.UpdateAsync(created with { Bio = null });

        var stored = await ReadRawAsync("users", created.Id);
        Assert.False(stored.Contains("bio"));
    }

    [Fact]
    public async Task EventUpdate_KeepsTheFieldsANewerApiVersionWroteInsideTheConfig()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Nested") with { Config = new EventConfig { Theme = "Horreur" } });
        await SetRawFieldAsync("events", created.Id, "config.fieldFromANewerVersion", "kept");

        await events.UpdateAsync(created with { Config = new EventConfig { Theme = "Comédie" } });

        var config = (await ReadRawAsync("events", created.Id))["config"].AsBsonDocument;
        Assert.Equal("kept", config["fieldFromANewerVersion"].AsString);
        Assert.Equal("Comédie", config["theme"].AsString);
    }

    [Fact]
    public async Task EventUpdate_ClearingAnOptionalConfigField_RemovesItFromTheSubDocument()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Nested") with
        {
            Config = new EventConfig { Theme = "Horreur", AllowSeries = true }
        });

        await events.UpdateAsync(created with { Config = new EventConfig() });

        var config = (await ReadRawAsync("events", created.Id))["config"].AsBsonDocument;
        Assert.False(config.Contains("theme"));
        Assert.False(config.Contains("allowSeries"));
        Assert.True(config.Contains("wheelMode"));
    }

    [Fact]
    public async Task EventUpdate_ConfigStoredAsNull_IsReplacedByTheNewConfig()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Null config"));
        await SetRawNullAsync("events", created.Id, "config");

        await events.UpdateAsync(created with { Config = new EventConfig { Theme = "Comédie" } });

        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.Equal("Comédie", reloaded!.Config?.Theme);
    }

    [Fact]
    public async Task EventUpdate_ConfigAbsentFromTheStoredEvent_WritesTheWholeConfig()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("No config"));
        Assert.False((await ReadRawAsync("events", created.Id)).Contains("config"));

        await events.UpdateAsync(created with { Config = new EventConfig { Theme = "Comédie", WinnerCount = 3 } });

        var reloaded = await events.GetBySlugAsync(created.Slug);
        Assert.Equal("Comédie", reloaded!.Config?.Theme);
        Assert.Equal(3, reloaded.Config?.WinnerCount);
    }

    [Fact]
    public async Task EventUpdate_ClearingTheConfig_RemovesTheSubDocument()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Nested") with { Config = new EventConfig { Theme = "Horreur" } });

        await events.UpdateAsync(created with { Config = null });

        Assert.False((await ReadRawAsync("events", created.Id)).Contains("config"));
    }

    [Fact]
    public async Task EventUpdate_TextLookingLikeAnExpression_IsStoredVerbatim()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Plain"));

        await events.UpdateAsync(created with
        {
            Title = "$title",
            Config = new EventConfig { Theme = "$$ROOT" }
        });

        var stored = await ReadRawAsync("events", created.Id);
        Assert.Equal("$title", stored["title"].AsString);
        Assert.Equal("$$ROOT", stored["config"]["theme"].AsString);
    }

    [Fact]
    public async Task EventUpdate_EventStoredWithoutAWriteSequence_StartsCountingAtOne()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Old event"));
        await UnsetRawFieldAsync("events", created.Id, "writeSeq");

        await events.UpdateAsync(created with { Title = "Rewritten" });

        var stored = await ReadRawAsync("events", created.Id);
        Assert.Equal(1L, stored["writeSeq"].AsInt64);
    }

    [Fact]
    public async Task EventUpdate_ArrayElements_AreRewrittenWhole_TheirUnknownFieldsAreLost()
    {
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var created = await events.AddAsync(NewEvent("Winners") with
        {
            Winners = [new EventWinner { MovieId = ObjectId.GenerateNewId().ToString(), Method = WinnerPickMethod.Wheel, PickedAt = Now }]
        });
        await SetRawFieldAsync("events", created.Id, "winners.0.fieldFromANewerVersion", "lost");

        await events.UpdateAsync(created with { Title = "Rewritten" });

        var winner = (await ReadRawAsync("events", created.Id))["winners"][0].AsBsonDocument;
        Assert.False(winner.Contains("fieldFromANewerVersion"));
        Assert.Equal("wheel", winner["pickMethod"].AsString);
    }

    [Fact]
    public async Task UserUpdate_KeepsTheFieldsANewerApiVersionWroteInsideTheAvatarPhoto()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("nested") with
        {
            AvatarPhoto = new AvatarPhoto { Key = "first", IsActive = true, UpdatedAt = Now }
        });
        await SetRawFieldAsync("users", created.Id, "avatarPhoto.fieldFromANewerVersion", "kept");

        await users.UpdateAsync(created with { AvatarPhoto = new AvatarPhoto { Key = "second", IsActive = false, UpdatedAt = Now } });

        var photo = (await ReadRawAsync("users", created.Id))["avatarPhoto"].AsBsonDocument;
        Assert.Equal("kept", photo["fieldFromANewerVersion"].AsString);
        Assert.Equal("second", photo["key"].AsString);
        Assert.False(photo["isActive"].AsBoolean);
    }

    [Fact]
    public async Task UserUpdate_AvatarPhotoStoredAsNull_IsReplacedByTheNewPhoto()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("nullphoto"));
        await SetRawNullAsync("users", created.Id, "avatarPhoto");

        await users.UpdateAsync(created with { AvatarPhoto = new AvatarPhoto { Key = "fresh", IsActive = true, UpdatedAt = Now } });

        var stored = await ReadRawAsync("users", created.Id);
        Assert.Equal("fresh", stored["avatarPhoto"]["key"].AsString);
    }

    [Fact]
    public async Task UserUpdate_ClearingTheAvatarPhoto_RemovesTheSubDocument()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("clearphoto") with
        {
            AvatarPhoto = new AvatarPhoto { Key = "first", IsActive = true, UpdatedAt = Now }
        });

        await users.UpdateAsync(created with { AvatarPhoto = null });

        Assert.False((await ReadRawAsync("users", created.Id)).Contains("avatarPhoto"));
    }

    [Fact]
    public async Task UserUpdate_Banner_RoundTripsAndClearingItRemovesTheSubDocuments()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var banner = ProfileBanner.FromFilm(693134, "Dune", "/sunset.jpg", Now);
        var photo = new BannerPhoto { Key = "kept", UpdatedAt = Now };
        var created = await users.AddAsync(NewUser("banneruser"));

        var withBanner = await users.UpdateAsync(created with { Banner = banner, BannerPhoto = photo });
        Assert.Equal(banner, (await users.GetByIdAsync(created.Id))!.Banner);
        Assert.Equal(photo, (await users.GetByIdAsync(created.Id))!.BannerPhoto);

        await users.UpdateAsync(withBanner with { Banner = null, BannerPhoto = null });

        var cleared = await users.GetByIdAsync(created.Id);
        Assert.Null(cleared!.Banner);
        Assert.Null(cleared.BannerPhoto);
        var raw = await ReadRawAsync("users", created.Id);
        Assert.False(raw.Contains("banner"));
        Assert.False(raw.Contains("bannerPhoto"));
    }

    [Fact]
    public async Task MovieRatingUpsert_ReplacesTheValueAndKeepsOneDocumentPerParticipant()
    {
        using var scope = _factory.Services.CreateScope();
        var ratings = scope.ServiceProvider.GetRequiredService<IMovieRatingRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var movieId = ObjectId.GenerateNewId().ToString();
        var participantId = ObjectId.GenerateNewId().ToString();
        var rating = new MovieRating { EventId = eventId, MovieId = movieId, ParticipantId = participantId, Value = 6 };

        var first = await ratings.UpsertAsync(rating);
        var second = await ratings.UpsertAsync(rating with { Value = 9 });

        Assert.Equal(first.Id, second.Id);
        Assert.Equal(9, second.Value);
        Assert.Equal(first.CreatedAt, second.CreatedAt);
        var listed = Assert.Single(await ratings.ListByEventIdAsync(eventId));
        Assert.Equal(9, listed.Value);
        Assert.Equal(participantId, Assert.Single(await ratings.ListByParticipantIdsAsync([participantId])).ParticipantId);
        Assert.Equal(eventId, Assert.Single(await ratings.ListByEventIdsAsync([eventId])).EventId);
        Assert.Empty(await ratings.ListByEventIdsAsync([ObjectId.GenerateNewId().ToString()]));
        Assert.Empty(await ratings.ListByEventIdsAsync(["not-an-object-id"]));

        Assert.True(await ratings.DeleteAsync(eventId, movieId, participantId));
        Assert.False(await ratings.DeleteAsync(eventId, movieId, participantId));
        Assert.Empty(await ratings.ListByEventIdAsync(eventId));
    }

    [Fact]
    public async Task SeenMarkAdd_TwiceInsideAUnitOfWork_KeepsOneMarkAndItsFirstId()
    {
        using var scope = _factory.Services.CreateScope();
        var unitOfWork = scope.ServiceProvider.GetRequiredService<IUnitOfWork>();
        var seenMarks = scope.ServiceProvider.GetRequiredService<ISeenMarkRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var movieId = ObjectId.GenerateNewId().ToString();
        var participantId = ObjectId.GenerateNewId().ToString();
        var mark = new SeenMark { EventId = eventId, MovieId = movieId, ParticipantId = participantId, CreatedAt = Now, UpdatedAt = Now };

        SeenMark? first = null;
        SeenMark? second = null;
        await unitOfWork.ExecuteAsync(async token =>
        {
            first = await seenMarks.AddAsync(mark, token);
            second = await seenMarks.AddAsync(mark, token);
        });
        var third = await seenMarks.AddAsync(mark);

        Assert.False(string.IsNullOrEmpty(first!.Id));
        Assert.Equal(first.Id, second!.Id);
        Assert.Equal(first.Id, third.Id);
        Assert.Equal(first.Id, Assert.Single(await seenMarks.ListByParticipantIdsAsync([participantId])).Id);
        Assert.Equal(1, (await seenMarks.AggregateByMovieIdsAsync(eventId, [movieId]))[movieId].Count);
    }

    [Fact]
    public async Task MovieRatingTargetedDeletes_RemoveOnlyTheGivenMoviesOrParticipantOfThatEvent()
    {
        using var scope = _factory.Services.CreateScope();
        var ratings = scope.ServiceProvider.GetRequiredService<IMovieRatingRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var otherEventId = ObjectId.GenerateNewId().ToString();
        var purgedMovie = ObjectId.GenerateNewId().ToString();
        var keptMovie = ObjectId.GenerateNewId().ToString();
        var purgedParticipant = ObjectId.GenerateNewId().ToString();
        var keptParticipant = ObjectId.GenerateNewId().ToString();
        await ratings.UpsertAsync(new MovieRating { EventId = eventId, MovieId = purgedMovie, ParticipantId = keptParticipant, Value = 1 });
        await ratings.UpsertAsync(new MovieRating { EventId = eventId, MovieId = purgedMovie, ParticipantId = purgedParticipant, Value = 2 });
        await ratings.UpsertAsync(new MovieRating { EventId = eventId, MovieId = keptMovie, ParticipantId = keptParticipant, Value = 3 });
        await ratings.UpsertAsync(new MovieRating { EventId = eventId, MovieId = keptMovie, ParticipantId = purgedParticipant, Value = 4 });
        await ratings.UpsertAsync(new MovieRating { EventId = otherEventId, MovieId = purgedMovie, ParticipantId = purgedParticipant, Value = 5 });

        await ratings.DeleteByMovieIdsAsync(eventId, []);
        await ratings.DeleteByMovieIdsAsync(eventId, ["not-an-id"]);
        await ratings.DeleteByEventAndParticipantAsync(eventId, "not-an-id");
        Assert.Equal(4, (await ratings.ListByEventIdAsync(eventId)).Count);

        await ratings.DeleteByMovieIdsAsync(eventId, [purgedMovie]);
        Assert.Equal([3, 4], (await ratings.ListByEventIdAsync(eventId)).Select(r => r.Value).Order());

        await ratings.DeleteByEventAndParticipantAsync(eventId, purgedParticipant);
        Assert.Equal(3, Assert.Single(await ratings.ListByEventIdAsync(eventId)).Value);

        Assert.Equal(5, Assert.Single(await ratings.ListByEventIdAsync(otherEventId)).Value);
    }

    [Fact]
    public async Task MalformedObjectIds_ReadAsAbsent_InsteadOfThrowing()
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var participants = scope.ServiceProvider.GetRequiredService<IParticipantRepository>();
        var ratings = scope.ServiceProvider.GetRequiredService<IMovieRatingRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();
        var participantId = ObjectId.GenerateNewId().ToString();

        Assert.Null(await movies.GetByIdAndEventIdAsync("not-an-id", eventId));
        Assert.Null(await participants.FindByIdAndEventIdAsync(new string('z', 24), eventId));
        Assert.False(await ratings.DeleteAsync(eventId, "not-an-id", participantId));
    }

    [Fact]
    public async Task WatchlistFacts_ListsTheItemsWithoutRuntimeOrVote_AndUpdateFillsThem()
    {
        using var scope = _factory.Services.CreateScope();
        var watchlist = scope.ServiceProvider.GetRequiredService<IWatchlistRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        await watchlist.AddAsync(NewWatchlistItem(userId, 1, runtimeMinutes: null, voteAverage: null));
        await watchlist.AddAsync(NewWatchlistItem(userId, 2, runtimeMinutes: 0, voteAverage: 6.5));
        await watchlist.AddAsync(NewWatchlistItem(userId, 3, runtimeMinutes: 98, voteAverage: null));
        await watchlist.AddAsync(NewWatchlistItem(userId, 4, runtimeMinutes: 98, voteAverage: 6.5));

        var missing = await watchlist.ListMissingFactsAsync(1000);

        Assert.Equal([1, 2, 3], missing.Where(i => i.UserId == userId).Select(i => i.TmdbId).Order());

        var first = await watchlist.GetOneAsync(userId, 1, MovieMediaType.Movie);
        await watchlist.UpdateFactsAsync(first!.Id, 104, 7.4);
        var third = await watchlist.GetOneAsync(userId, 3, MovieMediaType.Movie);
        await watchlist.UpdateFactsAsync(third!.Id, 98, null);

        var filled = await watchlist.GetOneAsync(userId, 1, MovieMediaType.Movie);
        Assert.Equal(104, filled!.RuntimeMinutes);
        Assert.Equal(7.4, filled.VoteAverage);
        var stillWithoutVote = await watchlist.GetOneAsync(userId, 3, MovieMediaType.Movie);
        Assert.Null(stillWithoutVote!.VoteAverage);
        Assert.Equal(
            [2, 3],
            (await watchlist.ListMissingFactsAsync(1000)).Where(i => i.UserId == userId).Select(i => i.TmdbId).Order());
    }

    [Fact]
    public async Task MigrationLease_IsHeldByOneInstanceUntilReleasedOrExpired()
    {
        using var scope = _factory.Services.CreateScope();
        var history = scope.ServiceProvider.GetRequiredService<IMigrationHistoryRepository>();
        var migrationId = "contract-lease-" + Guid.NewGuid().ToString("N");
        var lease = TimeSpan.FromMinutes(30);

        Assert.True(await history.TryAcquireLeaseAsync(migrationId, "instance-a", Now, lease));
        Assert.False(await history.TryAcquireLeaseAsync(migrationId, "instance-b", Now.AddMinutes(1), lease));
        Assert.True(await history.TryAcquireLeaseAsync(migrationId, "instance-a", Now.AddMinutes(1), lease));
        Assert.True(await history.TryAcquireLeaseAsync(migrationId, "instance-b", Now.AddMinutes(32), lease));

        await history.ReleaseLeaseAsync(migrationId, "instance-a");
        Assert.False(await history.TryAcquireLeaseAsync(migrationId, "instance-a", Now.AddMinutes(33), lease));

        await history.ReleaseLeaseAsync(migrationId, "instance-b");
        Assert.True(await history.TryAcquireLeaseAsync(migrationId, "instance-a", Now.AddMinutes(33), lease));
    }

    [Fact]
    public async Task MigrationLease_ConcurrentClaims_OnlyOneInstanceWins()
    {
        using var scope = _factory.Services.CreateScope();
        var history = scope.ServiceProvider.GetRequiredService<IMigrationHistoryRepository>();
        var migrationId = "contract-lease-" + Guid.NewGuid().ToString("N");

        var claims = await Task.WhenAll(Enumerable.Range(0, 8).Select(i =>
            history.TryAcquireLeaseAsync(migrationId, $"instance-{i}", Now, TimeSpan.FromMinutes(30))));

        Assert.Single(claims, won => won);
    }

    [Fact]
    public async Task UserCards_CarryTheAvatarTheHandleAndTheProfileVisibility()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var visible = await users.AddAsync(NewUser("cardpublic") with { AvatarId = "avatar-7", AccentColor = AccentColor.Orange, AvatarFrame = AvatarFrame.Critic });
        var hidden = await users.AddAsync(NewUser("cardprivate") with { IsProfilePublic = false });

        var cards = await users.ListCardsByIdsAsync([visible.Id, hidden.Id, ObjectId.GenerateNewId().ToString()]);

        Assert.Equal(2, cards.Count);
        var visibleCard = cards.Single(c => c.Id == visible.Id);
        Assert.Equal("avatar-7", visibleCard.DisplayedAvatarId);
        Assert.Equal(visible.Handle, visibleCard.Handle);
        Assert.True(visibleCard.IsProfilePublic);
        Assert.Equal(AccentColor.Orange, visibleCard.AccentColor);
        Assert.Equal(AvatarFrame.Critic, visibleCard.AvatarFrame);
        var hiddenCard = cards.Single(c => c.Id == hidden.Id);
        Assert.False(hiddenCard.IsProfilePublic);
        Assert.Equal(AccentColor.Default, hiddenCard.AccentColor);
        Assert.Null(hiddenCard.AvatarFrame);
    }

    [Fact]
    public async Task ASuspendedMember_IsMarkedOnTheirCard_AndLeavesTheSearchAndThePublicProfiles()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var active = await users.AddAsync(NewUser("shownmember"));
        var suspended = await users.AddAsync(NewUser("suspendedmember") with { Suspension = new AccountSuspension(DateTimeOffset.UnixEpoch, ModerationRule.SpamOrBot) });

        var cards = await users.ListCardsByIdsAsync([active.Id, suspended.Id]);
        var profiles = (await users.ListPublicProfilesAsync(0)).Select(profile => profile.UserId).ToList();

        Assert.False(cards.Single(card => card.Id == active.Id).IsSuspended);
        Assert.True(cards.Single(card => card.Id == suspended.Id).IsSuspended);
        Assert.Contains(active.Id, profiles);
        Assert.DoesNotContain(suspended.Id, profiles);
        Assert.Single(await users.SearchPublicAsync(active.Handle, 20));
        Assert.Empty(await users.SearchPublicAsync(suspended.Handle, 20));
    }

    [Fact]
    public async Task UserCardsByHandles_FindEachHandleWhateverItsCaseOrPadding()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var visible = await users.AddAsync(NewUser("handlepublic") with { AvatarId = "avatar-3" });
        var hidden = await users.AddAsync(NewUser("handleprivate") with { IsProfilePublic = false });

        var cards = await users.ListCardsByHandlesAsync(
            [visible.Handle.ToUpperInvariant(), $"  {hidden.Handle} ", hidden.Handle, "nobody" + Guid.NewGuid().ToString("N")[..12], "  "]);

        Assert.Equal(2, cards.Count);
        var visibleCard = cards.Single(c => c.Id == visible.Id);
        Assert.Equal(("avatar-3", visible.Handle, true), (visibleCard.DisplayedAvatarId, visibleCard.Handle, visibleCard.IsProfilePublic));
        var hiddenCard = cards.Single(c => c.Id == hidden.Id);
        Assert.Equal((hidden.Handle, false), (hiddenCard.Handle, hiddenCard.IsProfilePublic));
        Assert.Empty(await users.ListCardsByHandlesAsync([]));
    }

    [Theory]
    [InlineData(NotificationDedupChannel.Push)]
    [InlineData(NotificationDedupChannel.InApp)]
    public async Task NotificationDedup_ReleasedClaim_CanBeClaimedAgain(NotificationDedupChannel channel)
    {
        using var scope = _factory.Services.CreateScope();
        var dedup = scope.ServiceProvider.GetRequiredService<INotificationDedupRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        var key = "evt-" + Guid.NewGuid().ToString("N");

        Assert.True(await dedup.TryClaimAsync(userId, UserNotificationType.EventReminder1h, key, channel));
        Assert.False(await dedup.TryClaimAsync(userId, UserNotificationType.EventReminder1h, key, channel));
        await dedup.ReleaseAsync(userId, UserNotificationType.EventReminder1h, key, channel);

        Assert.True(await dedup.TryClaimAsync(userId, UserNotificationType.EventReminder1h, key, channel));
    }

    [Theory]
    [InlineData(NotificationDedupChannel.Push)]
    [InlineData(NotificationDedupChannel.InApp)]
    public async Task NotificationDedup_WasClaimedSince_SeesOnlyClaimsFromThatTimeOn(NotificationDedupChannel channel)
    {
        using var scope = _factory.Services.CreateScope();
        var dedup = scope.ServiceProvider.GetRequiredService<INotificationDedupRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        var key = "evt-" + Guid.NewGuid().ToString("N");
        var before = DateTimeOffset.UtcNow.AddMinutes(-5);

        Assert.False(await dedup.WasClaimedSinceAsync(userId, UserNotificationType.EventReminder1h, key, channel, before));
        Assert.True(await dedup.TryClaimAsync(userId, UserNotificationType.EventReminder1h, key, channel));

        Assert.True(await dedup.WasClaimedSinceAsync(userId, UserNotificationType.EventReminder1h, key, channel, before));
        Assert.False(await dedup.WasClaimedSinceAsync(userId, UserNotificationType.EventReminder1h, key, channel, DateTimeOffset.UtcNow.AddHours(1)));
        Assert.False(await dedup.WasClaimedSinceAsync(userId, UserNotificationType.EventReminder24h, key, channel, before));
    }

    private static WatchedTitle NewWatchedTitle(
        string ownerId,
        int tmdbId,
        DateTimeOffset watchedAt,
        MovieMediaType mediaType = MovieMediaType.Movie) => new()
        {
            OwnerId = ownerId,
            TmdbId = tmdbId,
            MediaType = mediaType,
            Title = $"Film {tmdbId}",
            Year = "1999",
            WatchedAt = watchedAt,
            CreatedAt = watchedAt,
            UpdatedAt = watchedAt
        };

    [Fact]
    public async Task WatchedTitles_ListTheTitlesOfTheirOwner_WithoutTheRestOfTheEntry()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var otherId = ObjectId.GenerateNewId().ToString();
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 1920, Now));
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 1920, Now, MovieMediaType.Tv));
        await watched.AddIfAbsentAsync(NewWatchedTitle(otherId, 603, Now));

        var titles = await watched.ListTitlesByOwnerAsync(ownerId);

        Assert.Equal(
            [new MovieListTitle(1920, MovieMediaType.Movie), new MovieListTitle(1920, MovieMediaType.Tv)],
            titles.OrderBy(title => title.MediaType));
        Assert.Empty(await watched.ListTitlesByOwnerAsync(ObjectId.GenerateNewId().ToString()));
    }

    [Fact]
    public async Task WatchedTitles_ListTheEntriesOfSeveralOwners_ForTheAskedTitlesOnly()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var lea = ObjectId.GenerateNewId().ToString();
        var tom = ObjectId.GenerateNewId().ToString();
        var stranger = ObjectId.GenerateNewId().ToString();
        await watched.AddIfAbsentAsync(NewWatchedTitle(lea, 603, Now) with { Rating = 8 });
        await watched.AddIfAbsentAsync(NewWatchedTitle(lea, 1399, Now, MovieMediaType.Tv));
        await watched.AddIfAbsentAsync(NewWatchedTitle(lea, 680, Now));
        await watched.AddIfAbsentAsync(NewWatchedTitle(tom, 603, Now, MovieMediaType.Tv));
        await watched.AddIfAbsentAsync(NewWatchedTitle(tom, 1399, Now, MovieMediaType.Tv));
        await watched.AddIfAbsentAsync(NewWatchedTitle(stranger, 603, Now));

        var entries = await watched.ListByOwnersAndTitlesAsync(
            [lea, tom],
            [new MovieListTitle(603, MovieMediaType.Movie), new MovieListTitle(1399, MovieMediaType.Tv)]);

        Assert.Equal(
            [(lea, 603, MovieMediaType.Movie, (int?)8), (lea, 1399, MovieMediaType.Tv, null), (tom, 1399, MovieMediaType.Tv, null)],
            entries
                .Select(entry => (entry.OwnerId, entry.TmdbId, entry.MediaType, entry.Rating))
                .OrderBy(entry => entry.OwnerId == lea ? 0 : 1)
                .ThenBy(entry => entry.TmdbId));
        Assert.Empty(await watched.ListByOwnersAndTitlesAsync([], [new MovieListTitle(603, MovieMediaType.Movie)]));
        Assert.Empty(await watched.ListByOwnersAndTitlesAsync([lea], []));
    }

    [Fact]
    public async Task WatchedTitles_RoundTripEveryFact_AndKeepTheFirstEntryOfATitle()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var watchedAt = Now.AddMilliseconds(123);

        var first = await watched.AddIfAbsentAsync(new WatchedTitle
        {
            OwnerId = ownerId,
            TmdbId = 603,
            Title = "Matrix",
            Year = "1999",
            PosterPath = "/api/v1/posters/tmdb/w500/matrix.jpg",
            VoteAverage = 8.2,
            RuntimeMinutes = 136,
            GenreIds = [28, 878],
            WatchedAt = watchedAt,
            Rating = 9,
            CreatedAt = watchedAt,
            UpdatedAt = watchedAt
        });
        var again = await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 603, Now.AddDays(1)));
        var stored = await watched.GetAsync(ownerId, 603, MovieMediaType.Movie);

        Assert.False(string.IsNullOrEmpty(first.Id));
        Assert.Equal((first.Id, watchedAt, 9), (again.Id, again.WatchedAt, again.Rating));
        Assert.NotNull(stored);
        Assert.Equal(
            (ownerId, "Matrix", "1999", "/api/v1/posters/tmdb/w500/matrix.jpg", (double?)8.2, (int?)136, watchedAt, (int?)9, watchedAt, watchedAt),
            (stored!.OwnerId, stored.Title, stored.Year, stored.PosterPath, stored.VoteAverage, stored.RuntimeMinutes, stored.WatchedAt, stored.Rating, stored.CreatedAt, stored.UpdatedAt));
        Assert.Equal([28, 878], stored.GenreIds);
        Assert.Null(await watched.GetAsync(ownerId, 603, MovieMediaType.Tv));
    }

    [Fact]
    public async Task WatchedTitles_ListTheOwnersLatestFirst_RateRemoveAndDeleteByOwner()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var otherId = ObjectId.GenerateNewId().ToString();
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 1, Now.AddDays(-3)));
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 2, Now));
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 2, Now.AddDays(-1), MovieMediaType.Tv));
        await watched.AddIfAbsentAsync(NewWatchedTitle(otherId, 1, Now));

        var listed = await watched.ListByOwnerAsync(ownerId);
        var rated = await watched.SetRatingAsync(ownerId, 1, MovieMediaType.Movie, 7, Now.AddHours(1));
        var cleared = await watched.SetRatingAsync(ownerId, 1, MovieMediaType.Movie, null, Now.AddHours(2));
        var missing = await watched.SetRatingAsync(ownerId, 1, MovieMediaType.Tv, 7, Now);
        var removed = await watched.RemoveAsync(ownerId, 2, MovieMediaType.Tv);
        var removedAgain = await watched.RemoveAsync(ownerId, 2, MovieMediaType.Tv);
        var deleted = await watched.DeleteAllForOwnerAsync(ownerId);

        Assert.Equal(
            [(2, MovieMediaType.Movie), (2, MovieMediaType.Tv), (1, MovieMediaType.Movie)],
            listed.Select(title => (title.TmdbId, title.MediaType)));
        Assert.Equal((7, Now.AddHours(1), Now.AddDays(-3)), (rated!.Rating, rated.UpdatedAt, rated.WatchedAt));
        Assert.Null(cleared!.Rating);
        Assert.Null(missing);
        Assert.True(removed);
        Assert.False(removedAgain);
        Assert.Equal(2, deleted);
        Assert.Empty(await watched.ListByOwnerAsync(ownerId));
        Assert.Single(await watched.ListByOwnerAsync(otherId));
    }

    [Fact]
    public async Task WatchedTitles_KeepTheirLetterboxdOrigin_AndLetterboxdOnlyRatesOrRemovesWhatItBrought()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 603, Now) with
        {
            Origin = WatchedOrigin.Letterboxd,
            LetterboxdSlug = "the-matrix",
            Rating = 8,
            RatingOrigin = WatchedOrigin.Letterboxd
        });
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 680, Now) with { Rating = 7 });
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 78, Now));
        await watched.AddIfAbsentAsync(NewWatchedTitle(ObjectId.GenerateNewId().ToString(), 603, Now) with { Origin = WatchedOrigin.Letterboxd });

        var fromLetterboxd = await watched.GetAsync(ownerId, 603, MovieMediaType.Movie);
        var unlabelledRating = await watched.ApplyLetterboxdRatingAsync(ownerId, 680, MovieMediaType.Movie, 2, Now.AddHours(1));
        var manual = await watched.SetRatingAsync(ownerId, 78, MovieMediaType.Movie, 9, Now.AddHours(1));
        var overManual = await watched.ApplyLetterboxdRatingAsync(ownerId, 78, MovieMediaType.Movie, 2, Now.AddHours(2));
        var overLetterboxd = await watched.ApplyLetterboxdRatingAsync(ownerId, 603, MovieMediaType.Movie, 10, Now.AddHours(2));
        var linked = await watched.LinkLetterboxdAsync(ownerId, 78, MovieMediaType.Movie, "blade-runner");
        var count = await watched.CountFromLetterboxdAsync(ownerId);
        var fromAFileBefore = await watched.HasFromLetterboxdFileAsync(ownerId);
        await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 604, Now) with { Origin = WatchedOrigin.Letterboxd });
        var fromAFile = await watched.HasFromLetterboxdFileAsync(ownerId);
        var manualId = (await watched.GetAsync(ownerId, 78, MovieMediaType.Movie))!.Id;
        var removedManual = await watched.RemoveFromLetterboxdAsync(ownerId, [manualId]);
        var removedLetterboxd = await watched.RemoveFromLetterboxdAsync(ownerId, [fromLetterboxd!.Id]);
        var manualAfter = await watched.GetAsync(ownerId, 78, MovieMediaType.Movie);

        Assert.Equal(
            (WatchedOrigin.Letterboxd, "the-matrix", (int?)8, (WatchedOrigin?)WatchedOrigin.Letterboxd),
            (fromLetterboxd!.Origin, fromLetterboxd.LetterboxdSlug, fromLetterboxd.Rating, fromLetterboxd.RatingOrigin));
        Assert.False(unlabelledRating);
        Assert.Equal((9, (WatchedOrigin?)WatchedOrigin.Manual), (manual!.Rating, manual.RatingOrigin));
        Assert.False(overManual);
        Assert.True(overLetterboxd);
        Assert.True(linked);
        Assert.Equal(1, count);
        Assert.False(fromAFileBefore);
        Assert.True(fromAFile);
        Assert.Equal(0, removedManual);
        Assert.Equal(1, removedLetterboxd);
        Assert.Equal(
            (WatchedOrigin.Manual, "blade-runner", (int?)9, (WatchedOrigin?)WatchedOrigin.Manual),
            (manualAfter!.Origin, manualAfter.LetterboxdSlug, manualAfter.Rating, manualAfter.RatingOrigin));
        Assert.Equal((int?)7, (await watched.GetAsync(ownerId, 680, MovieMediaType.Movie))!.Rating);
    }

    [Fact]
    public async Task WatchedTitles_AnOlderDocumentWithoutOrigins_IsManualAndKeepsItsRating()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        await database.GetCollection<BsonDocument>("watched_titles").InsertOneAsync(new BsonDocument
        {
            { "ownerId", ObjectId.Parse(ownerId) },
            { "tmdbId", 603 },
            { "mediaType", "movie" },
            { "title", "Matrix" },
            { "year", "1999" },
            { "watchedAt", Now.UtcDateTime },
            { "rating", 8 },
            { "createdAt", Now.UtcDateTime },
            { "updatedAt", Now.UtcDateTime }
        });

        var stored = await watched.GetAsync(ownerId, 603, MovieMediaType.Movie);
        var applied = await watched.ApplyLetterboxdRatingAsync(ownerId, 603, MovieMediaType.Movie, 2, Now.AddHours(1));

        Assert.Equal((WatchedOrigin.Manual, (string?)null, (WatchedOrigin?)null), (stored!.Origin, stored.LetterboxdSlug, stored.RatingOrigin));
        Assert.False(stored.LetterboxdMayRate);
        Assert.False(applied);
        Assert.Equal(0, await watched.RemoveFromLetterboxdAsync(ownerId, [stored!.Id]));
        Assert.Equal(0, await watched.CountFromLetterboxdAsync(ownerId));
    }

    [Fact]
    public async Task WatchedTitles_RemoveFromLetterboxdInOneGo_OnlyTheOwnersEntriesThatCameFromLetterboxd()
    {
        using var scope = _factory.Services.CreateScope();
        var watched = scope.ServiceProvider.GetRequiredService<IWatchedTitleRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var otherId = ObjectId.GenerateNewId().ToString();
        var matrix = await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 603, Now) with { Origin = WatchedOrigin.Letterboxd, LetterboxdSlug = "the-matrix" });
        var akira = await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 149, Now) with { Origin = WatchedOrigin.Letterboxd, LetterboxdSlug = "akira" });
        var kept = await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 1, Now) with { Origin = WatchedOrigin.Letterboxd, LetterboxdSlug = "one" });
        var manual = await watched.AddIfAbsentAsync(NewWatchedTitle(ownerId, 680, Now) with { LetterboxdSlug = "pulp-fiction" });
        var someoneElses = await watched.AddIfAbsentAsync(NewWatchedTitle(otherId, 603, Now) with { Origin = WatchedOrigin.Letterboxd });

        var removed = await watched.RemoveFromLetterboxdAsync(
            ownerId,
            [matrix.Id, akira.Id, manual.Id, someoneElses.Id, ObjectId.GenerateNewId().ToString(), "not-an-id"]);
        var nothing = await watched.RemoveFromLetterboxdAsync(ownerId, []);

        Assert.Equal(2, removed);
        Assert.Equal(0, nothing);
        Assert.Equal(
            [kept.TmdbId, manual.TmdbId],
            (await watched.ListByOwnerAsync(ownerId)).Select(title => title.TmdbId).Order());
        Assert.Single(await watched.ListByOwnerAsync(otherId));
    }

    [Fact]
    public async Task WatchlistItems_CountOnlyTheOwnersItemsLinkedToLetterboxd()
    {
        using var scope = _factory.Services.CreateScope();
        var watchlist = scope.ServiceProvider.GetRequiredService<IWatchlistRepository>();
        var userId = ObjectId.GenerateNewId().ToString();
        await watchlist.AddAsync(NewWatchlistItem(userId, 1, null, null) with { LetterboxdSlug = "one" });
        await watchlist.AddAsync(NewWatchlistItem(userId, 2, null, null));
        await watchlist.AddAsync(NewWatchlistItem(userId, 3, null, null));
        await watchlist.SetLetterboxdSlugAsync(userId, 3, MovieMediaType.Movie, "three");
        await watchlist.AddAsync(NewWatchlistItem(ObjectId.GenerateNewId().ToString(), 1, null, null) with { LetterboxdSlug = "one" });

        Assert.Equal(2, await watchlist.CountLinkedToLetterboxdAsync(userId));
    }

    private static SavedList NewSavedList(
        string ownerId,
        ListSourceType sourceType,
        string sourceId,
        DateTimeOffset createdAt,
        string name = "Harry Potter - Saga") => new()
        {
            OwnerId = ownerId,
            SourceType = sourceType,
            SourceId = sourceId,
            Name = name,
            CreatedAt = createdAt
        };

    [Fact]
    public async Task SavedLists_RoundTrip_ListTheOwnersNewestFirst_AndKeepTheFirstSaveOfASource()
    {
        using var scope = _factory.Services.CreateScope();
        var saved = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var otherId = ObjectId.GenerateNewId().ToString();
        var savedAt = Now.AddMilliseconds(123);

        var saga = await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.TmdbCollection, "1241", savedAt));
        await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.ExplorerTheme, "frissons", Now.AddHours(1), "frissons"));
        await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.ExplorerTheme, "1241", Now.AddHours(-1), "1241"));
        await saved.AddIfAbsentAsync(NewSavedList(otherId, ListSourceType.TmdbCollection, "1241", Now.AddHours(2)));
        var again = await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.TmdbCollection, "1241", Now.AddDays(1), "Autre nom"));

        var listed = await saved.ListByOwnerAsync(ownerId);
        var stored = await saved.GetAsync(ownerId, saga.Id);
        var found = await saved.FindBySourceAsync(ownerId, new ListSource(ListSourceType.TmdbCollection, "1241"));

        Assert.False(string.IsNullOrEmpty(saga.Id));
        Assert.Equal((saga.Id, savedAt, "Harry Potter - Saga"), (again.Id, again.CreatedAt, again.Name));
        Assert.Equal(
            [(ListSourceType.ExplorerTheme, "frissons"), (ListSourceType.TmdbCollection, "1241"), (ListSourceType.ExplorerTheme, "1241")],
            listed.Select(list => (list.SourceType, list.SourceId)));
        Assert.NotNull(stored);
        Assert.Equal(
            (saga.Id, ownerId, ListSourceType.TmdbCollection, "1241", "Harry Potter - Saga", savedAt),
            (stored!.Id, stored.OwnerId, stored.SourceType, stored.SourceId, stored.Name, stored.CreatedAt));
        Assert.Equal(saga.Id, found?.Id);
        Assert.Null(await saved.FindBySourceAsync(ownerId, new ListSource(ListSourceType.TmdbCollection, "10")));
        Assert.Null(await saved.GetAsync(otherId, saga.Id));
    }

    [Fact]
    public async Task SavedLists_SourceTypeWrittenByANewerVersion_IsLeftOutInsteadOfBreakingTheOthers()
    {
        using var scope = _factory.Services.CreateScope();
        var saved = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var saga = await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.TmdbCollection, "1241", Now));
        var unknownId = ObjectId.GenerateNewId();
        await database.GetCollection<BsonDocument>("saved_lists").InsertOneAsync(new BsonDocument
        {
            ["_id"] = unknownId,
            ["ownerId"] = ObjectId.Parse(ownerId),
            ["sourceType"] = "aTypeFromTheFuture",
            ["sourceId"] = "x",
            ["name"] = "Later",
            ["createdAt"] = Now.UtcDateTime
        });

        var listed = await saved.ListByOwnerAsync(ownerId);

        Assert.Equal([saga.Id], listed.Select(list => list.Id));
        Assert.Null(await saved.GetAsync(ownerId, unknownId.ToString()));
    }

    [Fact]
    public async Task SavedLists_SavedInTheSameInstant_ListTheLatestSaveFirst()
    {
        using var scope = _factory.Services.CreateScope();
        var saved = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var sameInstant = Now.AddMilliseconds(456);

        foreach (var sourceId in new[] { "1", "2", "3", "4" })
            await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.TmdbCollection, sourceId, sameInstant));

        var listed = await saved.ListByOwnerAsync(ownerId);

        Assert.Equal(["4", "3", "2", "1"], listed.Select(list => list.SourceId));
    }

    [Fact]
    public async Task SavedLists_CountDeleteAndDeleteByOwner_OnlyTouchTheOwnersLists()
    {
        using var scope = _factory.Services.CreateScope();
        var saved = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var otherId = ObjectId.GenerateNewId().ToString();
        var saga = await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.TmdbCollection, "1241", Now));
        await saved.AddIfAbsentAsync(NewSavedList(ownerId, ListSourceType.ExplorerTheme, "frissons", Now, "frissons"));
        var foreign = await saved.AddIfAbsentAsync(NewSavedList(otherId, ListSourceType.TmdbCollection, "1241", Now));

        var counted = await saved.CountByOwnerAsync(ownerId);
        var deletedByAStranger = await saved.DeleteAsync(ownerId, foreign.Id);
        var deleted = await saved.DeleteAsync(ownerId, saga.Id);
        var deletedAgain = await saved.DeleteAsync(ownerId, saga.Id);
        var deletedByOwner = await saved.DeleteAllForOwnerAsync(ownerId);

        Assert.Equal(2, counted);
        Assert.False(deletedByAStranger);
        Assert.True(deleted);
        Assert.False(deletedAgain);
        Assert.Equal(1, deletedByOwner);
        Assert.Equal(0, await saved.CountByOwnerAsync(ownerId));
        Assert.Single(await saved.ListByOwnerAsync(otherId));
    }

    [Fact]
    public async Task MovieLists_SearchTheOnesAUserOwnsOrSharesByName_NewestFirst()
    {
        using var scope = _factory.Services.CreateScope();
        var lists = scope.ServiceProvider.GetRequiredService<IMovieListRepository>();
        var marker = $"zq{Guid.NewGuid():N}"[..10];
        var userId = ObjectId.GenerateNewId().ToString();
        var strangerId = ObjectId.GenerateNewId().ToString();
        var own = await lists.AddAsync(new MovieList { OwnerId = userId, Name = $"Polar {marker}", CreatedAt = Now, UpdatedAt = Now });
        var shared = await lists.AddAsync(new MovieList
        {
            OwnerId = strangerId,
            Name = $"POLAR {marker} partagé",
            Members = [new MovieListMember(userId, Now)],
            CreatedAt = Now,
            UpdatedAt = Now.AddHours(1)
        });
        await lists.AddAsync(new MovieList { OwnerId = strangerId, Name = $"Polar {marker} étranger", IsPublic = true, CreatedAt = Now, UpdatedAt = Now.AddHours(2) });
        await lists.AddAsync(new MovieList { OwnerId = userId, Name = "Comédies", CreatedAt = Now, UpdatedAt = Now.AddHours(3) });

        var found = await lists.SearchSummariesAsync(userId, $"polâr {marker}", 10);
        var newestOnly = await lists.SearchSummariesAsync(userId, $"polar {marker}", 1);

        Assert.Equal([shared.Id, own.Id], found.Select(summary => summary.Id));
        Assert.Equal([shared.Id], newestOnly.Select(summary => summary.Id));
        Assert.Empty(await lists.SearchSummariesAsync(userId, " ", 10));
    }

    [Fact]
    public async Task MovieLists_SearchThePublicOnesByNameIgnoringCaseAndAccents_NewestFirst()
    {
        using var scope = _factory.Services.CreateScope();
        var lists = scope.ServiceProvider.GetRequiredService<IMovieListRepository>();
        var marker = $"zq{Guid.NewGuid():N}"[..10];
        var ownerId = ObjectId.GenerateNewId().ToString();
        var older = await lists.AddAsync(new MovieList
        {
            OwnerId = ownerId,
            Name = $"Ciné {marker} coréen",
            IsPublic = true,
            Items = [new MovieListItem { TmdbId = 670, Title = "Old Boy", Year = "2003", PosterPath = "/p.jpg", AddedAt = Now }],
            CreatedAt = Now,
            UpdatedAt = Now
        });
        var newer = await lists.AddAsync(new MovieList { OwnerId = ownerId, Name = $"CINE {marker} italien", IsPublic = true, CreatedAt = Now, UpdatedAt = Now.AddHours(1) });
        await lists.AddAsync(new MovieList { OwnerId = ownerId, Name = $"Ciné {marker} privé", CreatedAt = Now, UpdatedAt = Now.AddHours(2) });
        await lists.AddAsync(new MovieList { OwnerId = ownerId, Name = "Autre chose", IsPublic = true, CreatedAt = Now, UpdatedAt = Now.AddHours(3) });

        var found = await lists.SearchPublicSummariesAsync($"cinê {marker}".ToUpperInvariant(), 10);
        var firstOnly = await lists.SearchPublicSummariesAsync($"cine {marker}", 1);

        Assert.Equal([newer.Id, older.Id], found.Select(summary => summary.Id));
        Assert.Equal(1, found[1].ItemCount);
        Assert.Equal(["/p.jpg"], found[1].PosterPaths);
        Assert.Equal([newer.Id], firstOnly.Select(summary => summary.Id));
        Assert.Empty(await lists.SearchPublicSummariesAsync("  ", 10));
    }

    [Fact]
    public async Task MovieLists_KeepTheirVisibility_ListAndCountThePublicOnesOfACreator()
    {
        using var scope = _factory.Services.CreateScope();
        var lists = scope.ServiceProvider.GetRequiredService<IMovieListRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var otherId = ObjectId.GenerateNewId().ToString();
        var older = await lists.AddAsync(new MovieList
        {
            OwnerId = ownerId,
            Name = "Coréen",
            Description = "Séoul",
            IsPublic = true,
            Items = [new MovieListItem { TmdbId = 670, Title = "Old Boy", Year = "2003", PosterPath = "/p.jpg", AddedAt = Now }],
            CreatedAt = Now,
            UpdatedAt = Now
        });
        var hidden = await lists.AddAsync(new MovieList { OwnerId = ownerId, Name = "Pour plus tard", CreatedAt = Now, UpdatedAt = Now.AddHours(2) });
        var newer = await lists.AddAsync(new MovieList { OwnerId = ownerId, Name = "Hitchcock", IsPublic = true, CreatedAt = Now, UpdatedAt = Now.AddHours(1) });
        await lists.AddAsync(new MovieList { OwnerId = otherId, Name = "Autre", IsPublic = true, CreatedAt = Now, UpdatedAt = Now });

        var summaries = await lists.ListPublicSummariesAsync(ownerId);
        var counted = await lists.CountPublicByOwnerAsync(ownerId);
        var mine = await lists.ListSummariesAsync(ownerId);
        var shown = await lists.UpdateDetailsAsync(ownerId, hidden.Id, "Pour plus tard", null, isPublic: true, Now.AddHours(3));
        var countedAfter = await lists.CountPublicByOwnerAsync(ownerId);

        Assert.True(older.IsPublic);
        Assert.True((await lists.FindAsync(older.Id))!.IsPublic);
        Assert.True((await lists.FindAsync(hidden.Id))!.IsPublic);
        Assert.Equal([newer.Id, older.Id], summaries.Select(summary => summary.Id));
        var korean = summaries[1];
        Assert.Equal(("Coréen", "Séoul", true, 1, 1), (korean.Name, korean.Description, korean.IsPublic, korean.ItemCount, korean.MemberCount));
        Assert.Equal(["/p.jpg"], korean.PosterPaths);
        Assert.Equal([new MovieListTitle(670, MovieMediaType.Movie)], korean.Titles);
        Assert.Equal(2, counted);
        Assert.True(shown!.IsPublic);
        Assert.Equal(3, countedAfter);
        Assert.Equal(
            [(hidden.Id, false), (newer.Id, true), (older.Id, true)],
            mine.Select(summary => (summary.Id, summary.IsPublic)));
        Assert.Empty(await lists.ListPublicSummariesAsync("not-an-id"));
        Assert.Equal(0, await lists.CountPublicByOwnerAsync("not-an-id"));
    }

    [Fact]
    public async Task SavedMemberLists_KeepTheirSnapshot_AndRefreshItWithTheirName()
    {
        using var scope = _factory.Services.CreateScope();
        var saved = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        var ownerId = ObjectId.GenerateNewId().ToString();
        var listId = ObjectId.GenerateNewId().ToString();
        var creatorId = ObjectId.GenerateNewId().ToString();
        SavedListTitle psycho = new()
        {
            TmdbId = 539,
            Title = "Psychose",
            Year = "1960",
            PosterPath = "/psycho.jpg",
            VoteAverage = 8.4,
            RuntimeMinutes = 109,
            GenreIds = [27, 53]
        };
        SavedListTitle series = new() { TmdbId = 1920, MediaType = MovieMediaType.Tv, Title = "Twin Peaks", Year = "1990" };

        var stored = await saved.AddIfAbsentAsync(new SavedList
        {
            OwnerId = ownerId,
            SourceType = ListSourceType.MemberList,
            SourceId = listId,
            SourceOwnerId = creatorId,
            Name = "Hitchcock",
            CreatedAt = Now,
            Snapshot = [psycho]
        });
        var read = await saved.GetAsync(ownerId, stored.Id);
        var found = await saved.FindBySourceAsync(ownerId, new ListSource(ListSourceType.MemberList, listId));
        var byAStranger = await saved.RefreshSnapshotAsync(ObjectId.GenerateNewId().ToString(), stored.Id, creatorId, "Volée", []);
        var malformed = await saved.RefreshSnapshotAsync(ownerId, "not-an-id", creatorId, "Volée", []);
        var refreshed = await saved.RefreshSnapshotAsync(ownerId, stored.Id, creatorId, "Tout Hitchcock", [series, psycho]);
        var afterRefresh = await saved.GetAsync(ownerId, stored.Id);
        var emptied = await saved.RefreshSnapshotAsync(ownerId, stored.Id, creatorId, "Tout Hitchcock", []);
        var afterEmptying = await saved.GetAsync(ownerId, stored.Id);

        Assert.Equal(
            (ListSourceType.MemberList, listId, creatorId, "Hitchcock"),
            (read!.SourceType, read.SourceId, read.SourceOwnerId, read.Name));
        Assert.True(Assert.Single(read.Snapshot).SameFactsAs(psycho));
        Assert.Equal(stored.Id, found?.Id);
        Assert.False(byAStranger);
        Assert.False(malformed);
        Assert.True(refreshed);
        Assert.Equal("Tout Hitchcock", afterRefresh!.Name);
        Assert.Equal(2, afterRefresh.Snapshot.Count);
        Assert.True(afterRefresh.Snapshot[0].SameFactsAs(series));
        Assert.True(afterRefresh.Snapshot[1].SameFactsAs(psycho));
        Assert.True(emptied);
        Assert.Empty(afterEmptying!.Snapshot);
    }

    [Fact]
    public async Task SavedMemberLists_OfACreatorWhoLeft_LoseTheirNameAndTheirFilms_ForEveryOwner_AndStayForgotten()
    {
        using var scope = _factory.Services.CreateScope();
        var saved = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        var leaving = ObjectId.GenerateNewId().ToString();
        var staying = ObjectId.GenerateNewId().ToString();
        var gone = ObjectId.GenerateNewId().ToString();
        var deletedBefore = ObjectId.GenerateNewId().ToString();
        var kept = ObjectId.GenerateNewId().ToString();
        var firstOwner = ObjectId.GenerateNewId().ToString();
        var secondOwner = ObjectId.GenerateNewId().ToString();
        SavedListTitle psycho = new() { TmdbId = 539, Title = "Psychose", Year = "1960" };
        SavedList Saved(string ownerId, ListSourceType type, string sourceId, string? creatorId) => new()
        {
            OwnerId = ownerId,
            SourceType = type,
            SourceId = sourceId,
            SourceOwnerId = creatorId,
            Name = "Gardée",
            CreatedAt = Now,
            Snapshot = [psycho]
        };
        var first = await saved.AddIfAbsentAsync(Saved(firstOwner, ListSourceType.MemberList, gone, leaving));
        var second = await saved.AddIfAbsentAsync(Saved(secondOwner, ListSourceType.MemberList, deletedBefore, leaving));
        var other = await saved.AddIfAbsentAsync(Saved(firstOwner, ListSourceType.MemberList, kept, staying));
        var saga = await saved.AddIfAbsentAsync(Saved(firstOwner, ListSourceType.TmdbCollection, gone, null));

        var forgotten = await saved.ForgetListsOfCreatorAsync(leaving);
        var refreshedAfterwards = await saved.RefreshSnapshotAsync(firstOwner, first.Id, leaving, "Gardée", [psycho]);

        Assert.Equal(2, forgotten);
        Assert.False(refreshedAfterwards);
        foreach (var (ownerId, id) in new[] { (firstOwner, first.Id), (secondOwner, second.Id) })
        {
            var stored = (await saved.GetAsync(ownerId, id))!;
            Assert.Equal((string.Empty, 0, (string?)null), (stored.Name, stored.Snapshot.Count, stored.SourceOwnerId));
        }

        var untouched = (await saved.GetAsync(firstOwner, other.Id))!;
        Assert.Equal(("Gardée", 1, staying), (untouched.Name, untouched.Snapshot.Count, untouched.SourceOwnerId));
        var sagaAfter = (await saved.GetAsync(firstOwner, saga.Id))!;
        Assert.Equal(("Gardée", 1, (string?)null), (sagaAfter.Name, sagaAfter.Snapshot.Count, sagaAfter.SourceOwnerId));
        Assert.Equal(0, await saved.ForgetListsOfCreatorAsync(leaving));
        Assert.Equal(0, await saved.ForgetListsOfCreatorAsync("not-an-id"));
    }

    [Theory]
    [InlineData("not-an-id")]
    [InlineData("zzzzzzzzzzzzzzzzzzzzzzzz")]
    public async Task ByIdLookups_TreatAMalformedIdAsUnknown(string malformedId)
    {
        using var scope = _factory.Services.CreateScope();
        var movies = scope.ServiceProvider.GetRequiredService<IMovieRepository>();
        var participants = scope.ServiceProvider.GetRequiredService<IParticipantRepository>();
        var notifications = scope.ServiceProvider.GetRequiredService<IUserNotificationRepository>();
        var eventId = ObjectId.GenerateNewId().ToString();

        Assert.Null(await movies.GetByIdAsync(malformedId));
        Assert.Null(await movies.GetByIdAndEventIdAsync(malformedId, eventId));
        Assert.Null(await participants.FindByIdAndEventIdAsync(malformedId, eventId));
        await notifications.MarkReadAsync(ObjectId.GenerateNewId().ToString(), malformedId);
        var savedLists = scope.ServiceProvider.GetRequiredService<ISavedListRepository>();
        Assert.Null(await savedLists.GetAsync(eventId, malformedId));
        Assert.False(await savedLists.DeleteAsync(eventId, malformedId));
    }

    [Fact]
    public async Task EmailVerificationTokens_AreFoundUntilTheyExpire_ConsumedPerAccount_AndForgottenWithIt()
    {
        using var scope = _factory.Services.CreateScope();
        var tokens = scope.ServiceProvider.GetRequiredService<IEmailVerificationTokenRepository>();
        var owner = ObjectId.GenerateNewId().ToString();
        var other = ObjectId.GenerateNewId().ToString();
        var prefix = Guid.NewGuid().ToString("N");
        EmailVerificationToken Issued(string userId, string hash, DateTimeOffset at) =>
            new() { UserId = userId, TokenHash = prefix + hash, CreatedAt = at, ExpiresAtUtc = at.AddHours(48) };
        var older = await tokens.AddAsync(Issued(owner, "older", Now.AddHours(-2)));
        var latest = await tokens.AddAsync(Issued(owner, "latest", Now));
        await tokens.AddAsync(Issued(other, "other", Now));

        Assert.Equal(latest.Id, (await tokens.GetLatestForUserAsync(owner))!.Id);
        Assert.Equal(older.Id, (await tokens.FindUnexpiredAsync(prefix + "older", Now))!.Id);
        Assert.Null(await tokens.FindUnexpiredAsync(prefix + "older", Now.AddHours(46)));
        Assert.Null(await tokens.FindUnexpiredAsync(prefix + "unknown", Now));

        await tokens.ConsumeAllForUserAsync(owner, Now.AddMinutes(1));
        await tokens.ConsumeAllForUserAsync(owner, Now.AddMinutes(2));

        Assert.Equal(Now.AddMinutes(1), (await tokens.FindUnexpiredAsync(prefix + "latest", Now))!.ConsumedAt);
        Assert.Null((await tokens.FindUnexpiredAsync(prefix + "other", Now))!.ConsumedAt);
        Assert.Equal(2, await tokens.DeleteByUserIdAsync(owner));
        Assert.Null(await tokens.GetLatestForUserAsync(owner));
        Assert.NotNull(await tokens.GetLatestForUserAsync(other));
        Assert.Equal(0, await tokens.DeleteByUserIdAsync(" "));
    }

    [Fact]
    public async Task MarkEmailVerified_KeepsTheFirstConfirmation_AndMovesTheVersion()
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        var created = await users.AddAsync(NewUser("confirm"));

        Assert.True(await users.MarkEmailVerifiedAsync(created.Id, Now));
        Assert.False(await users.MarkEmailVerifiedAsync(created.Id, Now.AddDays(1)));
        Assert.False(await users.MarkEmailVerifiedAsync(ObjectId.GenerateNewId().ToString(), Now));
        Assert.False(await users.MarkEmailVerifiedAsync(" ", Now));

        var reloaded = (await users.GetByIdAsync(created.Id))!;
        Assert.Equal(Now, reloaded.EmailVerifiedAt);
        Assert.Equal(created.Version + 1, reloaded.Version);
        var renamed = await users.UpdateAsync(reloaded with { DisplayName = "Renamed" });
        Assert.Equal(Now, renamed.EmailVerifiedAt);
        Assert.Equal(Now, (await users.GetByIdAsync(created.Id))!.EmailVerifiedAt);
    }
}
