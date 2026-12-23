using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;
using MsOptions = Microsoft.Extensions.Options.Options;

namespace MoviePicker.Api.Tests.Infrastructure.Migrations;

public sealed class AskMembersToConfirmTheirAddressMigrationTests
{
    private static readonly DateTimeOffset Early = new(2026, 9, 14, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Recent = new(2026, 12, 17, 12, 0, 0, TimeSpan.Zero);

    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryEmailVerificationTokenRepository _tokens = new();
    private readonly Mock<IEmailVerificationMailer> _mailer = new();

    public AskMembersToConfirmTheirAddressMigrationTests()
    {
        _mailer.Setup(m => m.SendToEarlyMemberAsync(It.IsAny<User>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(EmailVerificationSending.Sent);
        _mailer.Setup(m => m.SendAsync(It.IsAny<User>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(EmailVerificationSending.Sent);
    }

    private AskMembersToConfirmTheirAddressMigration Sut(string site = "https://www.movie-picker.fr") =>
        new(
            _users,
            _tokens,
            _mailer.Object,
            MsOptions.Create(new MoviePickerOptions { PublicWebBaseUrl = site }),
            NullLogger<AskMembersToConfirmTheirAddressMigration>.Instance,
            TimeSpan.Zero);

    private Task<User> GivenAccountAsync(string handle, DateTimeOffset createdAt) =>
        _users.AddAsync(Account(handle, createdAt));

    private static User Account(string handle, DateTimeOffset createdAt) => new()
    {
        Email = $"{handle}@example.com",
        PasswordHash = "hash",
        DisplayName = handle,
        Handle = handle,
        CreatedAt = createdAt
    };

    private void AssertAskedAsEarlyMember(User user, Times times) =>
        _mailer.Verify(m => m.SendToEarlyMemberAsync(It.Is<User>(u => u.Id == user.Id), It.IsAny<CancellationToken>()), times);

    [Fact]
    public void Id_IsStableAndDated() =>
        Assert.Equal("2026-12-23-001-ask-members-to-confirm-their-address", Sut().Id);

    [Fact]
    public async Task ExecuteAsync_AccountOlderThanAddressConfirmation_GetsTheEmailWrittenForIt()
    {
        var early = await GivenAccountAsync("neo", Early);

        Assert.Equal(1, await Sut().ExecuteAsync());

        AssertAskedAsEarlyMember(early, Times.Once());
        _mailer.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ExecuteAsync_AccountCreatedSince_GetsTheUsualConfirmationEmail()
    {
        var recent = await GivenAccountAsync("trinity", Recent);

        Assert.Equal(1, await Sut().ExecuteAsync());

        _mailer.Verify(m => m.SendAsync(It.Is<User>(u => u.Id == recent.Id), null, It.IsAny<CancellationToken>()), Times.Once());
        _mailer.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ExecuteAsync_ConfirmedSuspendedAndGuestAccounts_ReceiveNothing()
    {
        await _users.AddAsync(Account("confirmed", Early) with { EmailVerifiedAt = Recent });
        await _users.AddAsync(Account("suspended", Early) with { Suspension = new AccountSuspension(Recent, null) });
        await _users.AddAsync(Account("guest", Early) with { GuestExpiresAt = Recent.AddDays(30) });

        Assert.Equal(0, await Sut().ExecuteAsync());

        _mailer.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ExecuteAsync_ReplayedAfterAnInterruption_NeverWritesTwiceToTheSameMember()
    {
        var alreadyAsked = await GivenAccountAsync("neo", Early);
        var askedLongAgo = await GivenAccountAsync("trinity", Early);
        await GivenTokenAsync(alreadyAsked, AskMembersToConfirmTheirAddressMigration.AskedSince);
        await GivenTokenAsync(askedLongAgo, AskMembersToConfirmTheirAddressMigration.AskedSince.AddDays(-3));

        Assert.Equal(1, await Sut().ExecuteAsync());

        AssertAskedAsEarlyMember(alreadyAsked, Times.Never());
        AssertAskedAsEarlyMember(askedLongAgo, Times.Once());
    }

    [Fact]
    public async Task ExecuteAsync_OneEmailFailing_StillWritesToTheOthers()
    {
        var failing = await GivenAccountAsync("neo", Early);
        var refused = await GivenAccountAsync("morpheus", Early);
        var other = await GivenAccountAsync("trinity", Early);
        _mailer.Setup(m => m.SendToEarlyMemberAsync(It.Is<User>(u => u.Id == failing.Id), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("mongo hiccup"));
        _mailer.Setup(m => m.SendToEarlyMemberAsync(It.Is<User>(u => u.Id == refused.Id), It.IsAny<CancellationToken>()))
            .ReturnsAsync(EmailVerificationSending.NotDelivered);

        Assert.Equal(1, await Sut().ExecuteAsync());

        AssertAskedAsEarlyMember(other, Times.Once());
    }

    [Theory]
    [InlineData("https://staging.movie-picker.fr")]
    [InlineData("http://localhost:5173")]
    [InlineData("")]
    public async Task ExecuteAsync_OutsideProduction_WritesToNobody(string site)
    {
        await GivenAccountAsync("neo", Early);

        Assert.Equal(0, await Sut(site).ExecuteAsync());

        _mailer.VerifyNoOtherCalls();
    }

    private Task<EmailVerificationToken> GivenTokenAsync(User user, DateTimeOffset createdAt) =>
        _tokens.AddAsync(new EmailVerificationToken
        {
            UserId = user.Id,
            TokenHash = user.Id,
            CreatedAt = createdAt,
            ExpiresAtUtc = createdAt.AddDays(30)
        });
}
