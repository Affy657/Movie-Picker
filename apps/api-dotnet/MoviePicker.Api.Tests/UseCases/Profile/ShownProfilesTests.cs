using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.UseCases.Auth.Passkeys;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Profile;

public sealed class ShownProfilesTests
{
    private const string Admin = "admin";

    private readonly InMemoryUserRepository _users = new();
    private readonly ShownProfiles _sut;

    public ShownProfilesTests()
    {
        _sut = new ShownProfiles(_users, new ListedAdmins([Admin]));
    }

    private Task<User> LeaAsync(bool isPublic = true, bool isSuspended = false) => _users.AddAsync(new User
    {
        Email = "lea@example.test",
        DisplayName = "Léa",
        Handle = "lea",
        IsProfilePublic = isPublic,
        Suspension = isSuspended ? new AccountSuspension(DateTimeOffset.UnixEpoch, ModerationRule.SpamOrBot) : null
    });

    [Theory]
    [InlineData(null)]
    [InlineData("member")]
    [InlineData(Admin)]
    public async Task RequireAsync_APublicProfile_IsShownToEveryone(string? viewerId)
    {
        var lea = await LeaAsync();

        Assert.Equal(lea.Id, (await _sut.RequireAsync(" LEA ", viewerId)).Id);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("member")]
    public async Task RequireAsync_ASuspendedMember_IsNotFound(string? viewerId)
    {
        await LeaAsync(isSuspended: true);

        var error = await Assert.ThrowsAsync<NotFoundException>(() => _sut.RequireAsync("lea", viewerId));

        Assert.Equal(ErrorCodes.ProfileNotFound, error.Reason);
    }

    [Fact]
    public async Task RequireAsync_ASuspendedMember_IsStillShownToAnAdmin()
    {
        var lea = await LeaAsync(isSuspended: true);

        Assert.Equal(lea.Id, (await _sut.RequireAsync("lea", Admin)).Id);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task RequireAsync_APrivateProfile_IsNotFoundEvenForAnAdmin(bool isSuspended)
    {
        await LeaAsync(isPublic: false, isSuspended);

        await Assert.ThrowsAsync<NotFoundException>(() => _sut.RequireAsync("lea", Admin));
    }

    [Fact]
    public async Task RequireAsync_AnUnknownHandle_IsNotFound() =>
        await Assert.ThrowsAsync<NotFoundException>(() => _sut.RequireAsync("nobody", Admin));
}
