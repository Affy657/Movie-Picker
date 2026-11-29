using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth;

public sealed class GetUserProfileHandlerTests
{
    [Fact]
    public async Task HandleAsync_UnknownUser_ThrowsNotFound()
    {
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("missing", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);
        var handler = new GetUserProfileHandler(users.Object);

        await Assert.ThrowsAsync<NotFoundException>(() => handler.HandleAsync("missing"));
    }

    [Fact]
    public async Task HandleAsync_ReturnsMaskedEmail()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            UiTheme = UiThemePreference.Dark,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal("id1", res.UserId);
        Assert.Equal("Bob", res.DisplayName);
        Assert.Equal(UiThemePreference.Dark, res.UiTheme);
        Assert.Contains("***", res.EmailMasked, StringComparison.Ordinal);
        Assert.DoesNotContain("bob@", res.EmailMasked, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task HandleAsync_ReturnsUnmaskedEmail()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal("bob@example.com", res.Email);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task HandleAsync_ReturnsWhenTheAddressWasConfirmed(bool confirmed)
    {
        var confirmedAt = new DateTimeOffset(2026, 11, 25, 9, 0, 0, TimeSpan.Zero);
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new User { Id = "id1", Email = "bob@example.com", EmailVerifiedAt = confirmed ? confirmedAt : null });

        var res = await new GetUserProfileHandler(users.Object).HandleAsync("id1");

        Assert.Equal(confirmed ? confirmedAt : (DateTimeOffset?)null, res.EmailVerifiedAt);
    }

    [Fact]
    public async Task HandleAsync_ReturnsLetterboxdUsername()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            LetterboxdUsername = "affy657",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal("affy657", res.LetterboxdUsername);
    }

    [Fact]
    public async Task HandleAsync_ReturnsLetterboxdPendingReconciliationCount()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            LetterboxdPendingReconciliationCount = 3,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal(3, res.LetterboxdPendingReconciliationCount);
    }

    [Fact]
    public async Task HandleAsync_ReturnsTheLetterboxdSyncTogglesAndLinkedCounts()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            LetterboxdUsername = "cinephile",
            LetterboxdSyncWatchlist = false,
            LetterboxdWatchlistCount = 14,
            LetterboxdWatchedCount = 230,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal(
            (false, true, 14, 230),
            (res.LetterboxdSyncWatchlist, res.LetterboxdSyncWatched, res.LetterboxdWatchlistCount, res.LetterboxdWatchedCount));
    }

    [Fact]
    public async Task HandleAsync_TwoFactorOn_SaysSoAndCountsTheBackupCodesLeft()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            DisplayName = "Bob",
            TwoFactor = new TwoFactorSettings
            {
                ProtectedSecret = "sealed",
                EnabledAt = DateTimeOffset.UtcNow,
                LastUsedStep = 0,
                BackupCodeHashes = ["a", "b", "c"]
            }
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);

        var res = await new GetUserProfileHandler(users.Object).HandleAsync("id1");

        Assert.Equal((true, 3), (res.TwoFactorEnabled, res.BackupCodesRemaining));
    }

    [Fact]
    public async Task HandleAsync_TwoFactorOff_SaysSoWithNoBackupCodes()
    {
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new User { Id = "id1", Email = "bob@example.com", DisplayName = "Bob" });

        var res = await new GetUserProfileHandler(users.Object).HandleAsync("id1");

        Assert.Equal((false, 0), (res.TwoFactorEnabled, res.BackupCodesRemaining));
    }

    [Fact]
    public async Task HandleAsync_Passkeys_CountsThemAndGivesThePromptSnooze()
    {
        var snoozedUntil = new DateTimeOffset(2026, 12, 29, 12, 0, 0, TimeSpan.Zero);
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            DisplayName = "Bob",
            Passkeys =
            [
                new Passkey { Id = "pk1", CredentialId = "c1", PublicKey = [1], Aaguid = Guid.Empty, CreatedAt = snoozedUntil },
                new Passkey { Id = "pk2", CredentialId = "c2", PublicKey = [1], Aaguid = Guid.Empty, CreatedAt = snoozedUntil }
            ],
            PasskeyPromptSnoozedUntil = snoozedUntil
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);

        var res = await new GetUserProfileHandler(users.Object).HandleAsync("id1");

        Assert.Equal((2, snoozedUntil), (res.PasskeyCount, res.PasskeyPromptSnoozedUntil));
    }

    [Fact]
    public async Task HandleAsync_NoPasswordWithLinkedIdentities_ReturnsHasPasswordFalseAndProviders()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = string.Empty,
            DisplayName = "Bob",
            Identities = [new LinkedIdentity { Provider = "google", Subject = "g-1", Email = "bob@example.com", LinkedAt = DateTimeOffset.UtcNow }],
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.False(res.HasPassword);
        Assert.Equal(["google"], res.LinkedProviders);
    }

    [Fact]
    public async Task HandleAsync_ReturnsCreatedAt()
    {
        var createdAt = new DateTimeOffset(2026, 6, 1, 12, 0, 0, TimeSpan.Zero);
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            CreatedAt = createdAt,
            UpdatedAt = createdAt
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal(createdAt, res.CreatedAt);
    }

    [Fact]
    public async Task HandleAsync_ReturnsTheWatchlistVisibility()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            IsWatchlistPublic = false,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.False(res.IsWatchlistPublic);
        Assert.True(res.IsWatchedPublic);
    }

    [Fact]
    public async Task HandleAsync_ReturnsTheWatchedVisibility()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            PasswordHash = "h",
            DisplayName = "Bob",
            IsWatchedPublic = false,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.False(res.IsWatchedPublic);
        Assert.True(res.IsWatchlistPublic);
    }

    [Fact]
    public async Task HandleAsync_ReturnsTheFavoritesInTheirOrder()
    {
        var user = new User
        {
            Id = "id1",
            Email = "bob@example.com",
            Favorites =
            [
                new FavoriteTitle { TmdbId = 1920, MediaType = MovieMediaType.Tv, Title = "Twin Peaks", Year = "1990" },
                new FavoriteTitle { TmdbId = 949, Title = "Heat", Year = "1995", PosterPath = "/api/v1/posters/abc" }
            ]
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("id1", It.IsAny<CancellationToken>())).ReturnsAsync(user);
        var handler = new GetUserProfileHandler(users.Object);

        var res = await handler.HandleAsync("id1");

        Assert.Equal(["Twin Peaks", "Heat"], res.Favorites.Select(f => f.Title));
        Assert.Equal(MovieMediaType.Tv, res.Favorites[0].MediaType);
        Assert.Equal("/api/v1/posters/abc", res.Favorites[1].PosterPath);
    }
}
