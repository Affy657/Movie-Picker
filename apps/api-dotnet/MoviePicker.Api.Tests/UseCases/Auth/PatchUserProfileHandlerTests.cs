using System.Text.Json;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.TriggerWarnings;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth;

public sealed class PatchUserProfileHandlerTests
{
    private static PatchUserProfileHandler Handler(
        IUserRepository users,
        IUserNotificationRepository? notifications = null) =>
        new(users, notifications ?? new InMemoryUserNotificationRepository(), new InMemoryUnitOfWork(), Mock.Of<IUsageRecorder>(), TimeProvider.System);

    private static User User(string id = "u1") =>
        new()
        {
            Id = id,
            Email = "a@b.co",
            PasswordHash = "h",
            DisplayName = "Old",
            UiTheme = UiThemePreference.System,
            CreatedAt = new DateTimeOffset(2024, 1, 1, 0, 0, 0, TimeSpan.Zero),
            UpdatedAt = new DateTimeOffset(2024, 1, 1, 0, 0, 0, TimeSpan.Zero)
        };

    [Fact]
    public async Task HandleAsync_UnknownUser_ThrowsNotFound()
    {
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("x", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        var handler = Handler(users.Object);

        await Assert.ThrowsAsync<NotFoundException>(() =>
            handler.HandleAsync("x", new PatchUserProfileRequest { DisplayName = "N" }));
    }

    [Fact]
    public async Task HandleAsync_NoFields_DoesNotCallUpdate()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest());

        users.Verify(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()), Times.Never);
        Assert.Equal("Old", res.DisplayName);
        Assert.Equal(UiThemePreference.System, res.UiTheme);
        Assert.Equal(u.CreatedAt, res.CreatedAt);
    }

    [Fact]
    public async Task HandleAsync_AlwaysReturnsTheUnmaskedEmail()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync(
            "u1",
            new PatchUserProfileRequest { DisplayName = "NewName" });

        Assert.Equal("a@b.co", res.Email);
    }

    [Fact]
    public async Task HandleAsync_UpdatesDisplayName()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync(
            "u1",
            new PatchUserProfileRequest { DisplayName = "NewName" });

        Assert.Equal("NewName", res.DisplayName);
        users.Verify(
            x => x.UpdateAsync(
                It.Is<User>(y => y.DisplayName == "NewName" && y.PasswordHash == u.PasswordHash),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_InvalidDisplayName_ThrowsBadRequest()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        var handler = Handler(users.Object);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync("u1", new PatchUserProfileRequest { DisplayName = "   " }));
    }

    [Fact]
    public async Task HandleAsync_UpdatesUiTheme()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { UiTheme = "light" });

        Assert.Equal(UiThemePreference.Light, res.UiTheme);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => y.UiTheme == UiThemePreference.Light), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Theory]
    [InlineData("99")]
    [InlineData("light,dark")]
    public async Task HandleAsync_UiThemeThatIsNotANamedTheme_FallsBackToSystem(string theme)
    {
        var u = User() with { UiTheme = UiThemePreference.Dark };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { UiTheme = theme });

        Assert.Equal(UiThemePreference.System, res.UiTheme);
    }

    [Theory]
    [InlineData("gold", AccentColor.Gold)]
    [InlineData("teal", AccentColor.Teal)]
    [InlineData("lime", AccentColor.Lime)]
    [InlineData("indigo", AccentColor.Purple)]
    [InlineData("cyan", AccentColor.Teal)]
    [InlineData("red", AccentColor.Pink)]
    public async Task HandleAsync_AccentColor_MovesARetiredColourToItsNearestOne(string sent, AccentColor expected)
    {
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(User());
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { AccentColor = sent });

        Assert.Equal(expected, res.AccentColor);
    }

    [Fact]
    public async Task HandleAsync_UpdatesRatingScale()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { RatingScale = "ten" });

        Assert.Equal(RatingScale.Ten, res.RatingScale);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => y.RatingScale == RatingScale.Ten), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task HandleAsync_DimWatchedAlone_IsSavedAndAnswered(bool dimWatched)
    {
        var (handler, users) = HandlerFor(User() with { DimWatched = !dimWatched });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { DimWatched = dimWatched });

        Assert.Equal(dimWatched, res.DimWatched);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => y.DimWatched == dimWatched), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task HandleAsync_LetterboxdSyncToggles_AreSavedWithoutResettingTheSyncState(bool syncWatchlist, bool syncWatched)
    {
        var lastSync = new DateTimeOffset(2026, 11, 12, 8, 0, 0, TimeSpan.Zero);
        var (handler, users) = HandlerFor(User() with
        {
            LetterboxdUsername = "cinephile",
            LetterboxdLastSyncAt = lastSync,
            LetterboxdPendingReconciliationCount = 2,
            LetterboxdWatchlistCount = 5,
            LetterboxdWatchedCount = 40
        });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest
        {
            LetterboxdSyncWatchlist = syncWatchlist,
            LetterboxdSyncWatched = syncWatched
        });

        Assert.Equal((syncWatchlist, syncWatched), (res.LetterboxdSyncWatchlist, res.LetterboxdSyncWatched));
        Assert.Equal((lastSync, 2, 5, 40), (res.LetterboxdLastSyncAt, res.LetterboxdPendingReconciliationCount, res.LetterboxdWatchlistCount, res.LetterboxdWatchedCount));
        users.Verify(
            x => x.UpdateAsync(
                It.Is<User>(y => y.LetterboxdSyncWatchlist == syncWatchlist && y.LetterboxdSyncWatched == syncWatched),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_PatchWithoutLetterboxdSyncToggles_KeepsThem()
    {
        var (handler, _) = HandlerFor(User() with { LetterboxdSyncWatchlist = false, LetterboxdSyncWatched = false });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = "Cinéphile" });

        Assert.False(res.LetterboxdSyncWatchlist);
        Assert.False(res.LetterboxdSyncWatched);
    }

    [Fact]
    public async Task HandleAsync_NewUser_SyncsBothLetterboxdListsByDefault()
    {
        var (handler, _) = HandlerFor(User());

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { LetterboxdUsername = "cinephile" });

        Assert.True(res.LetterboxdSyncWatchlist);
        Assert.True(res.LetterboxdSyncWatched);
    }

    [Fact]
    public async Task HandleAsync_HiddenTriggerWarnings_AreSavedAndAnswered()
    {
        var (handler, users) = HandlerFor(User());

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest
        {
            HiddenTriggerWarnings = [TriggerWarning.Vomiting, TriggerWarning.Suicide, TriggerWarning.Vomiting]
        });

        Assert.Equal([TriggerWarning.Suicide, TriggerWarning.Vomiting], res.HiddenTriggerWarnings);
        users.Verify(
            x => x.UpdateAsync(
                It.Is<User>(y => y.HiddenTriggerWarnings.SequenceEqual(new[] { TriggerWarning.Suicide, TriggerWarning.Vomiting })),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_EmptyHiddenTriggerWarnings_ShowsThemAllAgain()
    {
        var (handler, _) = HandlerFor(User() with { HiddenTriggerWarnings = [TriggerWarning.Suicide] });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { HiddenTriggerWarnings = [] });

        Assert.Empty(res.HiddenTriggerWarnings);
    }

    [Fact]
    public async Task HandleAsync_PatchWithoutHiddenTriggerWarnings_KeepsThem()
    {
        var (handler, _) = HandlerFor(User() with { HiddenTriggerWarnings = [TriggerWarning.AnimalDeath] });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = "Cinéphile" });

        Assert.Equal([TriggerWarning.AnimalDeath], res.HiddenTriggerWarnings);
    }

    [Fact]
    public async Task HandleAsync_NewUser_HidesNoTriggerWarning()
    {
        var (handler, _) = HandlerFor(User());

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = "Cinéphile" });

        Assert.Empty(res.HiddenTriggerWarnings);
    }

    [Fact]
    public async Task HandleAsync_PatchWithoutDimWatched_KeepsIt()
    {
        var (handler, _) = HandlerFor(User() with { DimWatched = true });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = "Cinéphile" });

        Assert.True(res.DimWatched);
    }

    [Fact]
    public async Task HandleAsync_UpdatesHandle_WhenAvailable()
    {
        var u = User() with { Handle = "old_handle" };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users.Setup(x => x.GetByHandleAsync("new_handle", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Handle = "NEW_HANDLE" });

        Assert.Equal("new_handle", res.Handle);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => y.Handle == "new_handle"), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_HandleTakenByOther_ThrowsConflict()
    {
        var u = User() with { Handle = "mine" };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.GetByHandleAsync("taken", It.IsAny<CancellationToken>()))
            .ReturnsAsync(User("u2") with { Handle = "taken" });
        var handler = Handler(users.Object);

        await Assert.ThrowsAsync<ConflictException>(() =>
            handler.HandleAsync("u1", new PatchUserProfileRequest { Handle = "taken" }));
    }

    [Fact]
    public async Task HandleAsync_InvalidHandle_ThrowsBadRequest()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        var handler = Handler(users.Object);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync("u1", new PatchUserProfileRequest { Handle = "ab" }));
    }

    [Fact]
    public async Task HandleAsync_BioTooLong_ThrowsBadRequest()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        var handler = Handler(users.Object);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = new string('x', 141) }));
    }

    [Fact]
    public async Task HandleAsync_EmptyBio_ClearsBio()
    {
        var u = User() with { Bio = "previous" };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = "   " });

        Assert.Null(res.Bio);
    }

    [Fact]
    public async Task HandleAsync_TogglesProfileVisibility()
    {
        var u = User() with { IsProfilePublic = true };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { IsProfilePublic = false });

        Assert.False(res.IsProfilePublic);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => !y.IsProfilePublic), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_TogglesWatchlistVisibility()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { IsWatchlistPublic = false });

        Assert.False(res.IsWatchlistPublic);
        Assert.True(res.IsProfilePublic);
        users.Verify(
            x => x.UpdateAsync(
                It.Is<User>(y => !y.IsWatchlistPublic && y.IsProfilePublic),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_TogglesWatchedVisibility_AloneOfTheOtherSettings()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var hidden = await handler.HandleAsync("u1", new PatchUserProfileRequest { IsWatchedPublic = false });

        Assert.False(hidden.IsWatchedPublic);
        Assert.True(hidden.IsWatchlistPublic);
        Assert.True(hidden.IsProfilePublic);
        users.Verify(
            x => x.UpdateAsync(
                It.Is<User>(y => !y.IsWatchedPublic && y.IsWatchlistPublic && y.IsProfilePublic),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_LeavesTheWatchedVisibility_WhenAnotherSettingChanges()
    {
        var u = User() with { IsWatchedPublic = false };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { IsWatchlistPublic = false });

        Assert.False(res.IsWatchedPublic);
    }

    [Fact]
    public async Task HandleAsync_UpdatesLetterboxdUsername()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { LetterboxdUsername = "  dave_v  " });

        Assert.Equal("dave_v", res.LetterboxdUsername);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => y.LetterboxdUsername == "dave_v"), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_InvalidLetterboxdUsername_ThrowsBadRequest()
    {
        var u = User();
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        var handler = Handler(users.Object);

        await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync("u1", new PatchUserProfileRequest { LetterboxdUsername = "dave/v" }));
        users.Verify(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_EmptyLetterboxdUsername_ClearsIt()
    {
        var u = User() with { LetterboxdUsername = "dave_v" };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("u1", It.IsAny<CancellationToken>())).ReturnsAsync(u);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        var handler = Handler(users.Object);

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { LetterboxdUsername = "" });

        Assert.Null(res.LetterboxdUsername);
    }

    private static Mock<IUserRepository> UsersAcceptingAnyFreeHandle(User user)
    {
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(x => x.GetByHandleAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        return users;
    }

    [Fact]
    public async Task HandleAsync_HandleChange_PointsTheNotificationsTheUserActedInToTheNewHandle()
    {
        var users = UsersAcceptingAnyFreeHandle(User() with { Handle = "ancien" });
        var notifications = new InMemoryUserNotificationRepository();
        await notifications.AddAsync(new UserNotification
        {
            UserId = "followed-1",
            Type = UserNotificationType.NewFollower,
            ActorHandle = "ancien",
            CreatedAt = DateTimeOffset.UtcNow
        });
        await notifications.AddAsync(new UserNotification
        {
            UserId = "host-1",
            Type = UserNotificationType.ParticipantJoined,
            ActorHandle = "ancien",
            CreatedAt = DateTimeOffset.UtcNow
        });
        await notifications.AddAsync(new UserNotification
        {
            UserId = "host-1",
            Type = UserNotificationType.MovieAdded,
            ActorHandle = "quelquun",
            CreatedAt = DateTimeOffset.UtcNow.AddMinutes(-1)
        });

        await Handler(users.Object, notifications).HandleAsync("u1", new PatchUserProfileRequest { Handle = "nouveau" });

        Assert.Equal("nouveau", Assert.Single(await notifications.ListByUserIdAsync("followed-1")).ActorHandle);
        Assert.Equal(
            ["nouveau", "quelquun"],
            (await notifications.ListByUserIdAsync("host-1")).Select(n => n.ActorHandle));
    }

    [Fact]
    public async Task HandleAsync_WithoutHandleChange_LeavesTheNotificationsAlone()
    {
        var users = UsersAcceptingAnyFreeHandle(User() with { Handle = "ancien" });
        var notifications = new Mock<IUserNotificationRepository>();

        await Handler(users.Object, notifications.Object).HandleAsync(
            "u1",
            new PatchUserProfileRequest { Handle = "ANCIEN", DisplayName = "Nouveau nom" });

        notifications.Verify(
            x => x.RenameActorHandleAsync(It.IsAny<string>(), It.IsAny<string>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    private static User LinkedToLetterboxd() => User() with
    {
        Handle = "dave",
        Bio = "Cinéphile du dimanche",
        AvatarId = "fox",
        Identities = [new LinkedIdentity { Provider = "google", Subject = "g-1", Email = "a@b.co" }],
        LetterboxdUsername = "dave_v",
        LetterboxdLastSyncAt = new DateTimeOffset(2024, 2, 1, 0, 0, 0, TimeSpan.Zero),
        LetterboxdLastSyncError = "letterboxd_sync_unavailable",
        LetterboxdListSyncs = new Dictionary<LetterboxdImportTarget, LetterboxdListSync>
        {
            [LetterboxdImportTarget.Watched] = new(new DateTimeOffset(2024, 2, 1, 0, 0, 0, TimeSpan.Zero), "letterboxd_sync_unavailable")
        },
        LetterboxdPendingReconciliationCount = 4,
        LetterboxdPendingChoiceKeys = ["dune-part-two"]
    };

    private static (PatchUserProfileHandler Handler, Mock<IUserRepository> Users) HandlerFor(User user)
    {
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User x, CancellationToken _) => x);
        return (Handler(users.Object), users);
    }

    [Fact]
    public async Task HandleAsync_AnswersTheSameProfileAsGetMe()
    {
        var user = LinkedToLetterboxd();
        var (handler, users) = HandlerFor(user);

        var patched = await handler.HandleAsync(user.Id, new PatchUserProfileRequest { DisplayName = user.DisplayName });
        var read = await new GetUserProfileHandler(users.Object).HandleAsync(user.Id);

        Assert.Equal(JsonSerializer.Serialize(read), JsonSerializer.Serialize(patched));
        Assert.Equal(4, patched.LetterboxdPendingReconciliationCount);
    }

    [Fact]
    public async Task HandleAsync_NothingToUpdate_StillAnswersThePendingReconciliationCount()
    {
        var (handler, _) = HandlerFor(LinkedToLetterboxd());

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest());

        Assert.Equal(4, res.LetterboxdPendingReconciliationCount);
    }

    [Theory]
    [InlineData("")]
    [InlineData("someone_else")]
    public async Task HandleAsync_DisconnectingOrChangingLetterboxd_ResetsThePendingReconciliationCount(string requested)
    {
        var (handler, users) = HandlerFor(LinkedToLetterboxd());

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { LetterboxdUsername = requested });

        Assert.Equal(0, res.LetterboxdPendingReconciliationCount);
        users.Verify(
            x => x.UpdateAsync(
                It.Is<User>(y => y.LetterboxdPendingReconciliationCount == 0
                    && y.LetterboxdPendingChoiceKeys == null
                    && y.LetterboxdListSyncs.Count == 0),
                It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_SameLetterboxdAccountInAnotherCase_KeepsThePendingReconciliationCount()
    {
        var (handler, users) = HandlerFor(LinkedToLetterboxd());

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { LetterboxdUsername = "DAVE_V" });

        Assert.Equal(4, res.LetterboxdPendingReconciliationCount);
        users.Verify(
            x => x.UpdateAsync(It.Is<User>(y => y.LetterboxdPendingReconciliationCount == 4), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_ResponseKeepsWhatThePatchDidNotTouch()
    {
        var (handler, _) = HandlerFor(User() with
        {
            Favorites = [new FavoriteTitle { TmdbId = 949, Title = "Heat", Year = "1995" }],
            LetterboxdPendingReconciliationCount = 4
        });

        var res = await handler.HandleAsync("u1", new PatchUserProfileRequest { Bio = "Cinéphile" });

        Assert.Equal(["Heat"], res.Favorites.Select(f => f.Title));
        Assert.Equal(4, res.LetterboxdPendingReconciliationCount);
    }
}
