using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using MoviePicker.Api.Tests.UseCases.Auth.Passkeys;
using Xunit;
using MsOptions = Microsoft.Extensions.Options.Options;

namespace MoviePicker.Api.Tests.UseCases.Auth.PasswordReset;

public sealed class ConfirmPasswordResetHandlerTests
{
    private static readonly DateTimeOffset TestEpoch = new(2026, 4, 29, 10, 0, 0, TimeSpan.Zero);

    private sealed class FakeTimeProvider : TimeProvider
    {
        private readonly DateTimeOffset _now;

        public FakeTimeProvider(DateTimeOffset now) => _now = now;

        public override DateTimeOffset GetUtcNow() => _now;
    }


    private static readonly string PlainToken = Base64UrlTestToken();
    private static readonly string[] expected = new[] { "update", "mark", "invalidateTokens", "invalidateSessions" };

    private static string Base64UrlTestToken()
    {
        Span<byte> b = stackalloc byte[24];
        for (var i = 0; i < b.Length; i++)
            b[i] = (byte)(i ^ 0x5a);
        return Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    private static User SampleUser(string id = "user-1", string email = "neo@example.com") =>
        new()
        {
            Id = id,
            Email = email,
            DisplayName = "Neo",
            PasswordHash = "old-hash",
            UiTheme = UiThemePreference.System,
            CreatedAt = TestEpoch,
            UpdatedAt = TestEpoch
        };

    private static ConfirmPasswordResetHandler CreateHandler(
        IUserRepository users,
        IPasswordResetTokenRepository tokens,
        IPasswordHasher hasher,
        IAuthSessionInvalidator sessions,
        TimeProvider clock,
        IPushSubscriptionRepository? pushSubscriptions = null,
        AdminPasskeyChanges? adminPasskeys = null,
        ILogger<ConfirmPasswordResetHandler>? logger = null,
        RecordingSecurityAlerts? alerts = null,
        AccessRevocationKit? access = null) =>
        new(
            users,
            tokens,
            hasher,
            (access ?? new AccessRevocationKit()).Service(sessions, pushSubscriptions),
            adminPasskeys ?? new AdminGuard([]).Changes(clock),
            alerts ?? new RecordingSecurityAlerts(),
            clock,
            logger ?? NullLogger<ConfirmPasswordResetHandler>.Instance);

    private sealed class AdminGuard(HashSet<string> adminIds)
    {
        public RecordingUnitOfWork UnitOfWork { get; } = new();
        public InMemoryAdminAuditRepository Audit { get; } = new();
        public List<EmailMessage> Sent { get; } = [];

        public AdminPasskeyChanges Changes(TimeProvider clock)
        {
            var email = new Mock<IEmailSender>();
            email
                .Setup(e => e.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
                .Callback<EmailMessage, CancellationToken>((message, _) => Sent.Add(message))
                .Returns(Task.CompletedTask);
            return new AdminPasskeyChanges(
                new ListedAdmins(adminIds),
                new AdminAuditJournal(Audit, UnitOfWork, clock, NullLogger<AdminAuditJournal>.Instance),
                email.Object,
                MsOptions.Create(new MoviePickerOptions { PublicWebBaseUrl = "https://www.movie-picker.fr" }),
                NullLogger<AdminPasskeyChanges>.Instance);
        }
    }

    private static User AdministratorWithAPasskey() => SampleUser() with
    {
        Identities = [new LinkedIdentity { Provider = "google", Subject = "g-1", Email = "neo@example.com", LinkedAt = TestEpoch.AddDays(-1) }],
        Passkeys = [new Passkey { Id = "pk1", CredentialId = "admin-key", PublicKey = [1], Aaguid = Guid.Empty, CreatedAt = TestEpoch.AddDays(-5) }],
        PasskeyUserHandle = "admin-handle"
    };

    private sealed record AdminResetRun(User Updated, List<string> WritesOutsideTheUnitOfWork, Mock<IAuthSessionInvalidator> Sessions);

    private static async Task<AdminResetRun> ResetAdministratorAsync(User admin, AdminGuard guard, RecordingSecurityAlerts? alerts = null)
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var outside = new List<string>();
        User? updated = null;
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(admin.Id, It.IsAny<CancellationToken>())).ReturnsAsync(admin);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .Callback(() => NoteWhereItRan("update", guard, outside))
            .ReturnsAsync((User u, CancellationToken _) => updated = u);
        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PasswordResetToken { Id = "tok-1", UserId = admin.Id, TokenHash = hash, CreatedAt = TestEpoch, ExpiresAtUtc = TestEpoch.AddMinutes(30) });
        tokens
            .Setup(x => x.MarkConsumedAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Callback(() => NoteWhereItRan("mark", guard, outside))
            .Returns(Task.CompletedTask);
        tokens
            .Setup(x => x.InvalidateActiveForUserAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Callback(() => NoteWhereItRan("invalidateTokens", guard, outside))
            .Returns(Task.CompletedTask);
        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash("abcd1234")).Returns("NEW_HASH");
        var sessions = new Mock<IAuthSessionInvalidator>();

        await CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock, adminPasskeys: guard.Changes(clock))
            .HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        return new AdminResetRun(updated!, outside, sessions);
    }

    private static void NoteWhereItRan(string write, AdminGuard guard, List<string> outside)
    {
        if (!guard.UnitOfWork.IsExecuting)
            outside.Add(write);
    }

    [Fact]
    public async Task HandleAsync_OnAnAdministratorAccount_KeepsThePasskeysThatGuardTheConsole_AndRevokesTheRest()
    {
        var admin = AdministratorWithAPasskey();

        var run = await ResetAdministratorAsync(admin, new AdminGuard([admin.Id]));

        Assert.Equal("NEW_HASH", run.Updated.PasswordHash);
        Assert.Equal("pk1", Assert.Single(run.Updated.Passkeys).Id);
        Assert.Equal("admin-handle", run.Updated.PasskeyUserHandle);
        Assert.Empty(run.Updated.Identities);
        run.Sessions.Verify(x => x.InvalidateAllForUserAsync(admin.Id, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_OnAnAdministratorAccount_JournalsTheResetWithItsWrites_AndSendsAnAlert()
    {
        var admin = AdministratorWithAPasskey();
        var guard = new AdminGuard([admin.Id]);

        var run = await ResetAdministratorAsync(admin, guard);

        Assert.Empty(run.WritesOutsideTheUnitOfWork);
        var entry = Assert.Single(await guard.Audit.ListOldestFirstAsync());
        Assert.Equal(AdminActionNames.PasswordReset, entry.Action);
        Assert.Equal(admin.Id, entry.ActorUserId);
        Assert.Equal(admin.Id, entry.TargetUserId);
        var alert = Assert.Single(guard.Sent);
        Assert.Equal(admin.Email, alert.ToEmail);
        Assert.Equal("Mot de passe réinitialisé sur votre compte administrateur", alert.Subject);
        Assert.Equal(AdminPasskeyChanges.ResetEmailTag, alert.Tag);
    }

    [Fact]
    public async Task HandleAsync_Success_DisconnectsTheAssistants()
    {
        var users = new InMemoryUserRepository();
        var user = await users.AddAsync(SampleUser());
        var tokens = new Mock<IPasswordResetTokenRepository>();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PasswordResetToken { Id = "tok-1", UserId = user.Id, TokenHash = hash, CreatedAt = TestEpoch, ExpiresAtUtc = TestEpoch.AddMinutes(30) });
        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash("abcd1234")).Returns("NEW_HASH");
        var access = new AccessRevocationKit();
        await access.ConnectAnAssistantAsync(user.Id);

        await CreateHandler(
                users, tokens.Object, hasher.Object, new Mock<IAuthSessionInvalidator>().Object, new FakeTimeProvider(TestEpoch), access: access)
            .HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        await access.AssertNoAssistantIsLeftAsync(user.Id);
    }

    [Fact]
    public async Task HandleAsync_OnAMemberAccount_NeitherJournalsNorAlerts()
    {
        var guard = new AdminGuard([]);

        var run = await ResetAdministratorAsync(AdministratorWithAPasskey(), guard);

        Assert.Empty(run.Updated.Passkeys);
        Assert.Empty(await guard.Audit.ListOldestFirstAsync());
        Assert.Empty(guard.Sent);
        Assert.Equal(0, guard.UnitOfWork.Executions);
    }

    [Fact]
    public async Task HandleAsync_EmptyToken_ThrowsBadRequest()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var users = new Mock<IUserRepository>();
        var tokens = new Mock<IPasswordResetTokenRepository>();
        var hasher = new Mock<IPasswordHasher>();
        var sessions = new Mock<IAuthSessionInvalidator>();

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync(new PasswordResetConfirmRequest { Token = "", NewPassword = "abcd1234" }));

        Assert.Equal(ErrorCodes.InvalidResetToken, ex.Reason);
        tokens.Verify(x => x.GetByTokenHashAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_PasswordTooShort_ThrowsBadRequest()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var users = new Mock<IUserRepository>();
        var tokens = new Mock<IPasswordResetTokenRepository>();
        var hasher = new Mock<IPasswordHasher>();
        var sessions = new Mock<IAuthSessionInvalidator>();

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abc1" }));

        Assert.Equal(ErrorCodes.PasswordTooShort, ex.Reason);
        tokens.Verify(x => x.GetByTokenHashAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_PasswordWithoutLetter_ThrowsBadRequest()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var users = new Mock<IUserRepository>();
        var tokens = new Mock<IPasswordResetTokenRepository>();
        var hasher = new Mock<IPasswordHasher>();
        var sessions = new Mock<IAuthSessionInvalidator>();

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "12345678" }));

        Assert.Equal(ErrorCodes.PasswordNeedsLetter, ex.Reason);
        tokens.Verify(x => x.GetByTokenHashAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_PasswordWithoutDigit_ThrowsBadRequest()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var users = new Mock<IUserRepository>();
        var tokens = new Mock<IPasswordResetTokenRepository>();
        var hasher = new Mock<IPasswordHasher>();
        var sessions = new Mock<IAuthSessionInvalidator>();

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcdefgh" }));

        Assert.Equal(ErrorCodes.PasswordNeedsDigit, ex.Reason);
        tokens.Verify(x => x.GetByTokenHashAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_TokenNotFound_ThrowsBadRequest()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var users = new Mock<IUserRepository>();
        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens
            .Setup(x => x.GetByTokenHashAsync(PasswordResetTokenFactory.Hash(PlainToken), It.IsAny<CancellationToken>()))
            .ReturnsAsync((PasswordResetToken?)null);
        var hasher = new Mock<IPasswordHasher>();
        var sessions = new Mock<IAuthSessionInvalidator>();

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" }));

        Assert.Equal(ErrorCodes.InvalidResetToken, ex.Reason);
        users.Verify(x => x.GetByIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_UserGone_ThrowsBadRequest()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = "user-1",
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync("user-1", It.IsAny<CancellationToken>())).ReturnsAsync((User?)null);

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);

        var hasher = new Mock<IPasswordHasher>();
        var sessions = new Mock<IAuthSessionInvalidator>();

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" }));

        Assert.Equal(ErrorCodes.InvalidResetToken, ex.Reason);
        users.Verify(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_HashesNewPasswordAndUpdatesUser()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser() with { PendingEmail = "someone-else@example.com" };
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        User? capturedUpdate = null;
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User u, CancellationToken _) =>
            {
                capturedUpdate = u;
                return u;
            });

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        tokens.Setup(x => x.MarkConsumedAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        tokens.Setup(x => x.InvalidateActiveForUserAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash("abcd1234")).Returns("NEW_HASH_FROM_HASHER");

        var sessions = new Mock<IAuthSessionInvalidator>();
        sessions.Setup(x => x.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(2L);

        var alerts = new RecordingSecurityAlerts();
        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock, alerts: alerts);

        await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        hasher.Verify(x => x.Hash("abcd1234"), Times.Once);
        Assert.NotNull(capturedUpdate);
        Assert.Equal("NEW_HASH_FROM_HASHER", capturedUpdate!.PasswordHash);
        Assert.Equal(TestEpoch, capturedUpdate.UpdatedAt);
        Assert.Null(capturedUpdate.PendingEmail);
        Assert.Equal([new SentSecurityAlert(user.Id, SecurityAlert.PasswordChanged, null)], alerts.Sent);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_DropsIdentitiesAndPasskeysAddedBeforeTheReset()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser() with
        {
            Identities =
            [
                new LinkedIdentity { Provider = "github", Subject = "gh-attacker", Email = "neo@example.com", LinkedAt = TestEpoch.AddDays(-1) },
                new LinkedIdentity { Provider = "google", Subject = "g-1", Email = "neo@example.com", LinkedAt = TestEpoch.AddDays(-1) }
            ],
            Passkeys = [new Passkey { Id = "pk1", CredentialId = "attacker", PublicKey = [1], Aaguid = Guid.Empty, CreatedAt = TestEpoch }],
            PasskeyUserHandle = "handle"
        };
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        User? capturedUpdate = null;
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User u, CancellationToken _) =>
            {
                capturedUpdate = u;
                return u;
            });

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash("abcd1234")).Returns("NEW_HASH_FROM_HASHER");

        var sessions = new Mock<IAuthSessionInvalidator>();
        sessions.Setup(x => x.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        Assert.NotNull(capturedUpdate);
        Assert.Empty(capturedUpdate!.Identities);
        Assert.Empty(capturedUpdate.Passkeys);
        Assert.Null(capturedUpdate.PasskeyUserHandle);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task HandleAsync_HappyPath_ConfirmsTheAddressTheLinkWasSentTo(bool confirmedBefore)
    {
        var confirmedAt = TestEpoch.AddDays(-30);
        var user = SampleUser() with { EmailVerifiedAt = confirmedBefore ? confirmedAt : null };
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        User? capturedUpdate = null;
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((User u, CancellationToken _) => capturedUpdate = u);
        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PasswordResetToken { Id = "tok-1", UserId = user.Id, TokenHash = hash, CreatedAt = TestEpoch, ExpiresAtUtc = TestEpoch.AddMinutes(30) });
        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash("abcd1234")).Returns("NEW_HASH");

        var logger = new CapturingLogger<ConfirmPasswordResetHandler>();

        await CreateHandler(users.Object, tokens.Object, hasher.Object, new Mock<IAuthSessionInvalidator>().Object, new FakeTimeProvider(TestEpoch), logger: logger)
            .HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        Assert.Equal(confirmedBefore ? confirmedAt : TestEpoch, capturedUpdate!.EmailVerifiedAt);
        var entry = Assert.Single(logger.Entries);
        Assert.Contains("user-1", entry.Message);
        Assert.DoesNotContain("@", entry.Message);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_MarksTokenConsumedAndInvalidatesOtherTokens()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>())).ReturnsAsync((User u, CancellationToken _) => u);

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        tokens.Setup(x => x.MarkConsumedAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        tokens.Setup(x => x.InvalidateActiveForUserAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash(It.IsAny<string>())).Returns("hash");

        var sessions = new Mock<IAuthSessionInvalidator>();
        sessions.Setup(x => x.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        tokens.Verify(x => x.MarkConsumedAsync("tok-1", TestEpoch, It.IsAny<CancellationToken>()), Times.Once);
        tokens.Verify(x => x.InvalidateActiveForUserAsync(user.Id, TestEpoch, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_CallsUpdateThenMarkThenInvalidateThenSessions()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var callOrder = new List<string>();

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users
            .Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .Callback(() => callOrder.Add("update"))
            .ReturnsAsync((User u, CancellationToken _) => u);

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        tokens
            .Setup(x => x.MarkConsumedAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Callback(() => callOrder.Add("mark"))
            .Returns(Task.CompletedTask);
        tokens
            .Setup(x => x.InvalidateActiveForUserAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Callback(() => callOrder.Add("invalidateTokens"))
            .Returns(Task.CompletedTask);

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash(It.IsAny<string>())).Returns("hash");

        var sessions = new Mock<IAuthSessionInvalidator>();
        sessions
            .Setup(x => x.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Callback(() => callOrder.Add("invalidateSessions"))
            .ReturnsAsync(1L);

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        Assert.Equal(expected, callOrder);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_InvalidatesAuthSessions()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>())).ReturnsAsync((User u, CancellationToken _) => u);

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        tokens.Setup(x => x.MarkConsumedAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        tokens.Setup(x => x.InvalidateActiveForUserAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash(It.IsAny<string>())).Returns("hash");

        var sessions = new Mock<IAuthSessionInvalidator>();
        sessions.Setup(x => x.InvalidateAllForUserAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(4L);

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        sessions.Verify(x => x.InvalidateAllForUserAsync(user.Id, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_RevokesThePushSubscriptions()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>())).ReturnsAsync((User u, CancellationToken _) => u);
        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash(It.IsAny<string>())).Returns("hash");
        var pushSubscriptions = new Mock<IPushSubscriptionRepository>();

        var handler = CreateHandler(
            users.Object,
            tokens.Object,
            hasher.Object,
            new Mock<IAuthSessionInvalidator>().Object,
            clock,
            pushSubscriptions.Object);

        await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        pushSubscriptions.Verify(x => x.DeleteByUserIdAsync(user.Id, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_PushRevocationFails_TheResetStillSucceeds()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };
        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>())).ReturnsAsync((User u, CancellationToken _) => u);
        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash(It.IsAny<string>())).Returns("hash");
        var pushSubscriptions = new Mock<IPushSubscriptionRepository>();
        pushSubscriptions.Setup(x => x.DeleteByUserIdAsync(user.Id, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("store unavailable"));

        var handler = CreateHandler(
            users.Object,
            tokens.Object,
            hasher.Object,
            new Mock<IAuthSessionInvalidator>().Object,
            clock,
            pushSubscriptions.Object);

        var response = await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        Assert.False(string.IsNullOrEmpty(response.Message));
        tokens.Verify(x => x.MarkConsumedAsync("tok-1", TestEpoch, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_HappyPath_ReturnsLocalizedSuccessMessage()
    {
        var clock = new FakeTimeProvider(TestEpoch);
        var user = SampleUser();
        var hash = PasswordResetTokenFactory.Hash(PlainToken);
        var stored = new PasswordResetToken
        {
            Id = "tok-1",
            UserId = user.Id,
            TokenHash = hash,
            CreatedAt = TestEpoch,
            ExpiresAtUtc = TestEpoch.AddMinutes(30),
            ConsumedAt = null
        };

        var users = new Mock<IUserRepository>();
        users.Setup(x => x.GetByIdAsync(user.Id, It.IsAny<CancellationToken>())).ReturnsAsync(user);
        users.Setup(x => x.UpdateAsync(It.IsAny<User>(), It.IsAny<CancellationToken>())).ReturnsAsync((User u, CancellationToken _) => u);

        var tokens = new Mock<IPasswordResetTokenRepository>();
        tokens.Setup(x => x.GetByTokenHashAsync(hash, It.IsAny<CancellationToken>())).ReturnsAsync(stored);
        tokens.Setup(x => x.MarkConsumedAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);
        tokens.Setup(x => x.InvalidateActiveForUserAsync(It.IsAny<string>(), It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()))
            .Returns(Task.CompletedTask);

        var hasher = new Mock<IPasswordHasher>();
        hasher.Setup(x => x.Hash(It.IsAny<string>())).Returns("hash");

        var sessions = new Mock<IAuthSessionInvalidator>();
        sessions.Setup(x => x.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);

        var handler = CreateHandler(users.Object, tokens.Object, hasher.Object, sessions.Object, clock);

        var res = await handler.HandleAsync(new PasswordResetConfirmRequest { Token = PlainToken, NewPassword = "abcd1234" });

        Assert.False(string.IsNullOrWhiteSpace(res.Message));
        Assert.Equal("Password reset, sign in with your new password", res.Message);
    }
}
