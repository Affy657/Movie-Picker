using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class CookieSignInTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 10, 0, 0, TimeSpan.Zero);

    private readonly InMemoryUserRepository _users = new();
    private readonly Mock<IAuthenticationService> _authentication = new();
    private readonly Mock<IAuthSessionInvalidator> _sessions = new();

    private DefaultHttpContext Http() => new()
    {
        RequestServices = new ServiceCollection()
            .AddSingleton(_authentication.Object)
            .AddSingleton<IUserRepository>(_users)
            .AddSingleton(_sessions.Object)
            .BuildServiceProvider()
    };

    private void VerifySignIns(Times times) =>
        _authentication.Verify(
            authentication => authentication.SignInAsync(
                It.IsAny<HttpContext>(),
                It.IsAny<string?>(),
                It.IsAny<ClaimsPrincipal>(),
                It.IsAny<AuthenticationProperties?>()),
            times);

    [Fact]
    public async Task SignInAsync_ActiveAccount_GetsItsSession()
    {
        var member = await _users.AddAsync(new User { Email = "lea@example.test", DisplayName = "Léa" });

        await CookieSignIn.SignInAsync(Http(), member.Id, member.DisplayName, SignInMethods.Password, TimeProvider.System);

        VerifySignIns(Times.Once());
    }

    [Fact]
    public async Task SignInAsync_SuspendedAccount_GetsNoSession_WhateverTheMethod()
    {
        var member = await _users.AddAsync(new User
        {
            Email = "bot@example.test",
            DisplayName = "Bot",
            Suspension = new AccountSuspension(Now, ModerationRule.SpamOrBot)
        });

        var refused = await Assert.ThrowsAsync<ForbiddenException>(() =>
            CookieSignIn.SignInAsync(Http(), member.Id, member.DisplayName, "google", TimeProvider.System));

        Assert.Equal(ErrorCodes.AccountSuspended, refused.Reason);
        VerifySignIns(Times.Never());
    }

    [Fact]
    public async Task SignInAsync_AccountSuspendedWhileItsSessionWasWritten_LosesItAgain()
    {
        var member = await _users.AddAsync(new User { Email = "bot@example.test", DisplayName = "Bot" });
        _authentication
            .Setup(authentication => authentication.SignInAsync(
                It.IsAny<HttpContext>(),
                It.IsAny<string?>(),
                It.IsAny<ClaimsPrincipal>(),
                It.IsAny<AuthenticationProperties?>()))
            .Returns(async () =>
            {
                var current = (await _users.GetByIdAsync(member.Id))!;
                await _users.UpdateAsync(current with { Suspension = new AccountSuspension(Now, ModerationRule.SpamOrBot) });
            });

        var refused = await Assert.ThrowsAsync<ForbiddenException>(() =>
            CookieSignIn.SignInAsync(Http(), member.Id, member.DisplayName, SignInMethods.Password, TimeProvider.System));

        Assert.Equal(ErrorCodes.AccountSuspended, refused.Reason);
        _sessions.Verify(sessions => sessions.InvalidateAllForUserAsync(member.Id, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task SignInAsync_ActiveAccount_KeepsItsSessions()
    {
        var member = await _users.AddAsync(new User { Email = "lea@example.test", DisplayName = "Léa" });

        await CookieSignIn.SignInAsync(Http(), member.Id, member.DisplayName, SignInMethods.Password, TimeProvider.System);

        _sessions.Verify(sessions => sessions.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
