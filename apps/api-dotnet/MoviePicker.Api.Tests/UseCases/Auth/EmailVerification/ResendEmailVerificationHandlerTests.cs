using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Auth.EmailVerification;

public sealed class ResendEmailVerificationHandlerTests
{
    [Fact]
    public async Task HandleAsync_SignedInAccount_SendsItsConfirmationEmailInTheAskedLanguage()
    {
        var users = new InMemoryUserRepository();
        var user = await users.AddAsync(new User { Email = "neo@example.com", DisplayName = "Neo", Handle = "neo" });
        var mailer = new Mock<IEmailVerificationMailer>();

        await new ResendEmailVerificationHandler(users, mailer.Object)
            .HandleAsync(user.Id, new EmailVerificationRequest { Locale = "en" });

        mailer.Verify(m => m.SendAsync(It.Is<User>(u => u.Id == user.Id), "en", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_AccountGone_IsRefusedWithoutSendingAnything()
    {
        var mailer = new Mock<IEmailVerificationMailer>();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            new ResendEmailVerificationHandler(new InMemoryUserRepository(), mailer.Object)
                .HandleAsync("gone", new EmailVerificationRequest()));

        Assert.Equal(ErrorCodes.UserNotFound, ex.Reason);
        mailer.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData(EmailVerificationSending.JustSent, ErrorCodes.EmailConfirmationJustSent)]
    [InlineData(EmailVerificationSending.DailyLimitReached, ErrorCodes.EmailConfirmationDailyLimit)]
    [InlineData(EmailVerificationSending.NotDelivered, ErrorCodes.EmailNotDelivered)]
    public async Task HandleAsync_NothingWasSent_SaysWhy(EmailVerificationSending sending, string reason)
    {
        var (users, user, mailer) = await AccountWhoseMailerAnswersAsync(sending);

        var ex = await Assert.ThrowsAnyAsync<MoviePickerException>(() =>
            new ResendEmailVerificationHandler(users, mailer.Object)
                .HandleAsync(user.Id, new EmailVerificationRequest()));

        Assert.Equal(reason, ex.Reason);
    }

    [Fact]
    public async Task HandleAsync_AddressAlreadyConfirmed_IsNotAnError()
    {
        var (users, user, mailer) = await AccountWhoseMailerAnswersAsync(EmailVerificationSending.AlreadyConfirmed);

        await new ResendEmailVerificationHandler(users, mailer.Object)
            .HandleAsync(user.Id, new EmailVerificationRequest());

        mailer.VerifyAll();
    }

    private static async Task<(InMemoryUserRepository Users, User User, Mock<IEmailVerificationMailer> Mailer)>
        AccountWhoseMailerAnswersAsync(EmailVerificationSending sending)
    {
        var users = new InMemoryUserRepository();
        var user = await users.AddAsync(new User { Email = "neo@example.com", DisplayName = "Neo", Handle = "neo" });
        var mailer = new Mock<IEmailVerificationMailer>();
        mailer.Setup(m => m.SendAsync(It.IsAny<User>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(sending);
        return (users, user, mailer);
    }
}
