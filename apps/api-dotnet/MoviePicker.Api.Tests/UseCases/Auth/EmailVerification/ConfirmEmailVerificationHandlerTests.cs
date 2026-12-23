using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.EmailVerification;

public sealed class ConfirmEmailVerificationHandlerTests
{
    private static readonly DateTimeOffset TestEpoch = new(2026, 11, 25, 9, 0, 0, TimeSpan.Zero);
    private const string PlainToken = "plain-confirmation-token";

    private sealed class FakeTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private sealed class Fixture
    {
        public InMemoryUserRepository Users { get; } = new();
        public InMemoryEmailVerificationTokenRepository Tokens { get; } = new();
        public InMemoryPasswordResetTokenRepository ResetTokens { get; } = new();
        public RecordingSecurityAlerts Alerts { get; } = new();
        public CapturingLogger<ConfirmEmailVerificationHandler> Logger { get; } = new();

        public ConfirmEmailVerificationHandler CreateHandler(DateTimeOffset? now = null) =>
            new(Users, Tokens, ResetTokens, new InMemoryUnitOfWork(), Alerts, new FakeTimeProvider(now ?? TestEpoch), Logger);

        public async Task<User> SeedUnconfirmedAsync() =>
            await Users.AddAsync(new User { Email = "neo@example.com", DisplayName = "Neo", Handle = "neo", PasswordHash = "hash" });

        public Task<EmailVerificationToken> IssueAsync(string userId, string plain = PlainToken, DateTimeOffset? createdAt = null, string? newAddress = null)
        {
            var issuedAt = createdAt ?? TestEpoch.AddHours(-1);
            return Tokens.AddAsync(new EmailVerificationToken
            {
                UserId = userId,
                TokenHash = PasswordResetTokenFactory.Hash(plain),
                NewAddressHash = newAddress is null ? null : NewAddressProof.Of(plain, newAddress),
                CreatedAt = issuedAt,
                ExpiresAtUtc = issuedAt.Add(EmailVerificationMailer.TokenLifetime)
            });
        }
    }

    [Fact]
    public async Task HandleAsync_LiveToken_ConfirmsTheAddressOfItsAccount()
    {
        var f = new Fixture();
        var user = await f.SeedUnconfirmedAsync();
        await f.IssueAsync(user.Id);

        await f.CreateHandler().HandleAsync(new EmailVerificationConfirmRequest { Token = PlainToken });

        var reloaded = await f.Users.GetByIdAsync(user.Id);
        Assert.Equal(TestEpoch, reloaded!.EmailVerifiedAt);
        var entry = Assert.Single(f.Logger.Entries);
        Assert.Contains(user.Id, entry.Message);
        Assert.DoesNotContain("@", entry.Message);
    }

    [Fact]
    public async Task HandleAsync_LiveToken_ConsumesEveryLinkSentToTheAccount()
    {
        var f = new Fixture();
        var user = await f.SeedUnconfirmedAsync();
        await f.IssueAsync(user.Id);
        await f.IssueAsync(user.Id, "older-token", TestEpoch.AddHours(-2));

        await f.CreateHandler().HandleAsync(new EmailVerificationConfirmRequest { Token = PlainToken });

        var older = await f.Tokens.FindUnexpiredAsync(PasswordResetTokenFactory.Hash("older-token"), TestEpoch);
        Assert.Equal(TestEpoch, older!.ConsumedAt);
    }

    [Fact]
    public async Task HandleAsync_TokenOpenedTwice_StaysConfirmedWithoutError()
    {
        var f = new Fixture();
        var user = await f.SeedUnconfirmedAsync();
        await f.IssueAsync(user.Id);
        await f.CreateHandler().HandleAsync(new EmailVerificationConfirmRequest { Token = PlainToken });

        await f.CreateHandler(TestEpoch.AddMinutes(5)).HandleAsync(new EmailVerificationConfirmRequest { Token = PlainToken });

        var reloaded = await f.Users.GetByIdAsync(user.Id);
        Assert.Equal(TestEpoch, reloaded!.EmailVerifiedAt);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("unknown-token")]
    public async Task HandleAsync_TokenNobodyWasSent_IsRefused(string token)
    {
        var f = new Fixture();
        var user = await f.SeedUnconfirmedAsync();
        await f.IssueAsync(user.Id);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            f.CreateHandler().HandleAsync(new EmailVerificationConfirmRequest { Token = token }));

        Assert.Equal(ErrorCodes.InvalidEmailVerificationToken, ex.Reason);
        Assert.Null((await f.Users.GetByIdAsync(user.Id))!.EmailVerifiedAt);
    }

    [Fact]
    public async Task HandleAsync_ExpiredToken_IsRefused()
    {
        var f = new Fixture();
        var user = await f.SeedUnconfirmedAsync();
        await f.IssueAsync(user.Id);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            f.CreateHandler(TestEpoch.Add(EmailVerificationMailer.TokenLifetime))
                .HandleAsync(new EmailVerificationConfirmRequest { Token = PlainToken }));

        Assert.Equal(ErrorCodes.InvalidEmailVerificationToken, ex.Reason);
        Assert.Null((await f.Users.GetByIdAsync(user.Id))!.EmailVerifiedAt);
    }

    [Fact]
    public async Task HandleAsync_AccountDeletedSinceTheEmail_IsRefused()
    {
        var f = new Fixture();
        await f.IssueAsync("gone-user");

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            f.CreateHandler().HandleAsync(new EmailVerificationConfirmRequest { Token = PlainToken }));

        Assert.Equal(ErrorCodes.InvalidEmailVerificationToken, ex.Reason);
    }

    private static EmailVerificationConfirmRequest Link => new() { Token = PlainToken };

    [Fact]
    public async Task HandleAsync_LinkSentToTheNewAddress_MovesTheAccountThere_AndTellsTheFormerOne()
    {
        var f = new Fixture();
        var user = await f.Users.UpdateAsync(await f.SeedUnconfirmedAsync() with { PendingEmail = "trinity@example.com" });
        await f.IssueAsync(user.Id, newAddress: "trinity@example.com");
        await f.ResetTokens.AddAsync(new PasswordResetToken
        {
            UserId = user.Id,
            TokenHash = "link-in-the-former-mailbox",
            CreatedAt = DateTimeOffset.UtcNow,
            ExpiresAtUtc = DateTimeOffset.UtcNow.AddHours(1)
        });

        await f.CreateHandler().HandleAsync(Link);

        var moved = await f.Users.GetByIdAsync(user.Id);
        Assert.Equal("trinity@example.com", moved!.Email);
        Assert.Equal(TestEpoch, moved.EmailVerifiedAt);
        Assert.Null(moved.PendingEmail);
        Assert.Equal([("neo@example.com", "trinity@example.com")], f.Alerts.AddressChanges);
        Assert.Null(await f.ResetTokens.GetByTokenHashAsync("link-in-the-former-mailbox"));
        Assert.All(f.Logger.Entries, entry => Assert.DoesNotContain("@", entry.Message));
    }

    [Fact]
    public async Task HandleAsync_LinkOpenedTwice_SucceedsWithoutASecondEmail()
    {
        var f = new Fixture();
        var user = await f.Users.UpdateAsync(await f.SeedUnconfirmedAsync() with { PendingEmail = "trinity@example.com" });
        await f.IssueAsync(user.Id, newAddress: "trinity@example.com");
        await f.CreateHandler().HandleAsync(Link);

        await f.CreateHandler().HandleAsync(Link);

        Assert.Single(f.Alerts.AddressChanges);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("morpheus@example.com")]
    public async Task HandleAsync_ChangeCancelledOrReplaced_RefusesTheFormerLink(string? pending)
    {
        var f = new Fixture();
        var user = await f.Users.UpdateAsync(await f.SeedUnconfirmedAsync() with { PendingEmail = pending });
        await f.IssueAsync(user.Id, newAddress: "trinity@example.com");

        var refused = await Assert.ThrowsAsync<BadRequestException>(() => f.CreateHandler().HandleAsync(Link));

        Assert.Equal(ErrorCodes.InvalidEmailVerificationToken, refused.Reason);
        var kept = await f.Users.GetByIdAsync(user.Id);
        Assert.Equal("neo@example.com", kept!.Email);
        Assert.Null(kept.EmailVerifiedAt);
    }

    [Fact]
    public async Task HandleAsync_AddressTakenMeanwhile_RefusesTheLink()
    {
        var f = new Fixture();
        var user = await f.Users.UpdateAsync(await f.SeedUnconfirmedAsync() with { PendingEmail = "trinity@example.com" });
        await f.IssueAsync(user.Id, newAddress: "trinity@example.com");
        await f.Users.AddAsync(new User { Email = "trinity@example.com", DisplayName = "Trinity", Handle = "trinity" });

        await Assert.ThrowsAsync<BadRequestException>(() => f.CreateHandler().HandleAsync(Link));

        Assert.Equal("neo@example.com", (await f.Users.GetByIdAsync(user.Id))!.Email);
        Assert.Empty(f.Alerts.AddressChanges);
    }
}
