using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Notifications;

public sealed class GetUnreadCountHandlerTests
{
    [Fact]
    public async Task HandleAsync_ReadsTheCounterWithoutListingTheNotifications()
    {
        var notifications = new Mock<IUserNotificationRepository>();
        notifications.Setup(n => n.GetUnreadCountAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(4);

        var result = await new GetUnreadCountHandler(notifications.Object).HandleAsync("u1");

        Assert.Equal(4, result.UnreadCount);
        notifications.Verify(
            n => n.ListByUserIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }
}

public sealed class GetInboxHandlerTests
{
    private readonly Mock<IUserNotificationRepository> _notifications = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<IMovieListRepository> _lists = new();
    private readonly Mock<IFriendGroupRepository> _groups = new();
    private readonly GetInboxHandler _sut;

    private static readonly UserCard Bob = new("bob-id", "avatar-1", "bob", IsProfilePublic: true, AvatarFrame: AvatarFrame.Flame);
    private static readonly UserCard Hidden = new("hidden-id", "avatar-2", "hidden", IsProfilePublic: false);
    private static readonly string[] DistinctActorsOfThePage = ["hidden", "bob", "Bob ", "gone"];
    private static readonly DateTimeOffset Now = new(2026, 11, 17, 18, 0, 0, TimeSpan.Zero);

    public GetInboxHandlerTests()
    {
        _users.Setup(u => u.ListCardsByHandlesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<string> handles, CancellationToken _) =>
                new[] { Bob, Hidden }.Where(card => handles.Any(h => h.Trim().Equals(card.Handle, StringComparison.OrdinalIgnoreCase))).ToList());
        _sut = new GetInboxHandler(_notifications.Object, _users.Object, _lists.Object, _groups.Object, new SteppingClock(Now));
    }

    [Fact]
    public async Task HandleAsync_AListInvitation_CarriesItsList_AndOffersAnAnswerOnlyWhileItIsPending()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.ListInvitation, ActorHandle = "bob", ListId = "l1", ListName = "Halloween" },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.ListInvitation, ActorHandle = "bob", ListId = "l2", ListName = "Nanars" },
                new UserNotification { Id = "n3", UserId = "u1", Type = UserNotificationType.NewFollower, ActorHandle = "bob" }
            ]);
        _lists.Setup(l => l.ListPendingInvitationIdsAsync("u1", It.IsAny<IReadOnlyCollection<string>>(), Now, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new HashSet<string> { "l2" });

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal(["listinvitation", "listinvitation", "newfollower"], result.Items.Select(i => i.Type));
        Assert.Equal([("l1", "Halloween", false), ("l2", "Nanars", true), (null, null, false)], result.Items.Select(i => (i.ListId, i.ListName, i.ListInvitationPending)));
        _lists.Verify(
            l => l.ListPendingInvitationIdsAsync(
                "u1",
                It.Is<IReadOnlyCollection<string>>(ids => ids.Count == 2 && ids.Contains("l1") && ids.Contains("l2")),
                Now,
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_AStreamingArrival_CarriesTheTitleToProposeAndItsPlatforms()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification
                {
                    Id = "n1",
                    UserId = "u1",
                    Type = UserNotificationType.StreamingArrival,
                    MovieTitle = "Severance",
                    TmdbId = 95396,
                    MediaType = MovieMediaType.Tv,
                    Providers = [new StreamingProvider("Apple TV+", "https://image.tmdb.org/t/p/w92/apple.png")],
                    GroupId = "g1",
                    GroupName = "Les cinéphiles"
                }
            ]);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        var item = Assert.Single(result.Items);
        Assert.Equal(("streamingarrival", "Severance", 95396, MovieMediaType.Tv, "g1"), (item.Type, item.MovieTitle, item.MovieTmdbId, item.MovieMediaType, item.GroupId));
        var provider = Assert.Single(item.Providers);
        Assert.Equal(("Apple TV+", "https://image.tmdb.org/t/p/w92/apple.png"), (provider.Name, provider.LogoPath));
    }

    [Fact]
    public async Task HandleAsync_AGroupInvitation_CarriesItsGroup_AndOffersAnAnswerOnlyWhileItIsPending()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.GroupInvitation, ActorHandle = "bob", GroupId = "g1", GroupName = "Les cinéphiles" },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.GroupInvitation, ActorHandle = "bob", GroupId = "g2", GroupName = "Le club du jeudi" },
                new UserNotification { Id = "n3", UserId = "u1", Type = UserNotificationType.ListInvitation, ActorHandle = "bob", ListId = "g2", ListName = "Nanars" }
            ]);
        _groups.Setup(g => g.ListPendingInvitationIdsAsync("u1", It.IsAny<IReadOnlyCollection<string>>(), Now, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new HashSet<string> { "g2" });
        _lists.Setup(l => l.ListPendingInvitationIdsAsync("u1", It.IsAny<IReadOnlyCollection<string>>(), Now, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new HashSet<string>());

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal(["groupinvitation", "groupinvitation", "listinvitation"], result.Items.Select(i => i.Type));
        Assert.Equal(
            [("g1", "Les cinéphiles", false, false), ("g2", "Le club du jeudi", true, false), (null, null, false, false)],
            result.Items.Select(i => (i.GroupId, i.GroupName, i.GroupInvitationPending, i.ListInvitationPending)));
        _groups.Verify(
            g => g.ListPendingInvitationIdsAsync(
                "u1",
                It.Is<IReadOnlyCollection<string>>(ids => ids.Count == 2 && ids.Contains("g1") && ids.Contains("g2")),
                Now,
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_APageWithoutGroupInvitations_ReadsNoGroup()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.NewFollower }]);

        await _sut.HandleAsync("u1", limit: null, offset: null);

        _groups.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task HandleAsync_APageWithoutListInvitations_ReadsNoList()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.EventPending }]);

        await _sut.HandleAsync("u1", limit: null, offset: null);

        _lists.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task HandleAsync_AnActorWithAPrivateProfile_KeepsTheirHandleOutOfTheInbox()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.NewFollower, ActorHandle = "hidden", ActorDisplayName = "Hidden" },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.ParticipantJoined, ActorHandle = "bob" },
                new UserNotification { Id = "n3", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "hidden" }
            ]);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal([null, "bob", null], result.Items.Select(i => i.ActorHandle));
        Assert.Equal("Hidden", result.Items[0].ActorDisplayName);
    }

    [Fact]
    public async Task HandleAsync_ResolvesEveryActorOfThePageInOneLookup()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.NewFollower, ActorHandle = "hidden" },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.ParticipantJoined, ActorHandle = "bob" },
                new UserNotification { Id = "n3", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "Bob " },
                new UserNotification { Id = "n4", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "gone" },
                new UserNotification { Id = "n5", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "bob" },
                new UserNotification { Id = "n6", UserId = "u1", Type = UserNotificationType.EventPending }
            ]);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal([null, "bob", "bob", null, "bob", null], result.Items.Select(i => i.ActorHandle));
        _users.Verify(
            u => u.ListCardsByHandlesAsync(
                It.Is<IReadOnlyCollection<string>>(handles =>
                    handles.Count == DistinctActorsOfThePage.Length && DistinctActorsOfThePage.All(handles.Contains)),
                It.IsAny<CancellationToken>()),
            Times.Once);
        _users.Verify(u => u.GetByHandleAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_ShowsEachActorsCurrentAvatar()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.NewFollower, ActorHandle = "bob", ActorAvatarId = "photo:old" },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "hidden", ActorAvatarId = "bolt" },
                new UserNotification { Id = "n3", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "gone", ActorAvatarId = "cute" }
            ]);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal(["avatar-1", "avatar-2", "cute"], result.Items.Select(i => i.ActorAvatarId));
    }

    [Fact]
    public async Task HandleAsync_ShowsEachActorsCurrentFrame()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.NewFollower, ActorHandle = "bob" },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "hidden" },
                new UserNotification { Id = "n3", UserId = "u1", Type = UserNotificationType.MovieAdded, ActorHandle = "gone" }
            ]);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal([AvatarFrame.Flame, null, null], result.Items.Select(i => i.ActorAvatarFrame));
    }

    [Fact]
    public async Task HandleAsync_APageWithoutActors_LooksNobodyUp()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.EventPending }]);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Null(Assert.Single(result.Items).ActorHandle);
        _users.Verify(u => u.ListCardsByHandlesAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_MapsItemsAndCountsUnreadAcrossAllPages()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(
            [
                new UserNotification { Id = "n1", UserId = "u1", Type = UserNotificationType.NewFollower, ActorHandle = "bob", IsRead = false },
                new UserNotification { Id = "n2", UserId = "u1", Type = UserNotificationType.MovieAdded, IsRead = true }
            ]);
        _notifications.Setup(n => n.GetUnreadCountAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(9);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Equal(2, result.Items.Count);
        Assert.Equal("newfollower", result.Items[0].Type);
        Assert.Equal("bob", result.Items[0].ActorHandle);
        Assert.Equal(9, result.UnreadCount);
        Assert.False(result.HasMore);
    }

    [Fact]
    public async Task HandleAsync_NoNotifications_ReturnsEmptyInbox()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _notifications.Setup(n => n.GetUnreadCountAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(0);

        var result = await _sut.HandleAsync("u1", limit: null, offset: null);

        Assert.Empty(result.Items);
        Assert.Equal(0, result.UnreadCount);
        Assert.False(result.HasMore);
    }

    [Fact]
    public async Task HandleAsync_MoreItemsThanPageSize_TrimsAndSetsHasMore()
    {
        var items = Enumerable.Range(0, 3)
            .Select(i => new UserNotification { Id = $"n{i}", UserId = "u1", Type = UserNotificationType.NewFollower })
            .ToList();
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 3, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync(items);
        _notifications.Setup(n => n.GetUnreadCountAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(0);

        var result = await _sut.HandleAsync("u1", limit: 2, offset: null);

        Assert.Equal(2, result.Items.Count);
        Assert.True(result.HasMore);
    }

    [Fact]
    public async Task HandleAsync_PassesOffsetThrough()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 31, 30, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _notifications.Setup(n => n.GetUnreadCountAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(0);

        await _sut.HandleAsync("u1", limit: null, offset: 30);

        _notifications.Verify(n => n.ListByUserIdAsync("u1", 31, 30, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_ClampsLimitToValidRange()
    {
        _notifications.Setup(n => n.ListByUserIdAsync("u1", 101, 0, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _notifications.Setup(n => n.GetUnreadCountAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(0);

        await _sut.HandleAsync("u1", limit: 500, offset: null);

        _notifications.Verify(n => n.ListByUserIdAsync("u1", 101, 0, It.IsAny<CancellationToken>()), Times.Once);
    }
}

public sealed class MarkAllReadHandlerTests
{
    [Fact]
    public async Task HandleAsync_DelegatesToRepository()
    {
        var notifications = new Mock<IUserNotificationRepository>();
        var sut = new MarkAllReadHandler(notifications.Object);

        await sut.HandleAsync("u1");

        notifications.Verify(n => n.MarkAllReadAsync("u1", It.IsAny<CancellationToken>()), Times.Once);
    }
}

public sealed class MarkOneReadHandlerTests
{
    [Fact]
    public async Task HandleAsync_DelegatesToRepository()
    {
        var notifications = new Mock<IUserNotificationRepository>();
        var sut = new MarkOneReadHandler(notifications.Object);

        await sut.HandleAsync("u1", "n1");

        notifications.Verify(n => n.MarkReadAsync("u1", "n1", It.IsAny<CancellationToken>()), Times.Once);
    }
}
