using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Migrations;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Migrations;

public sealed class ConfirmGmailAddressesLinkedToGoogleMigrationTests
{
    private static readonly DateTimeOffset LinkedAt = new(2026, 9, 23, 12, 0, 0, TimeSpan.Zero);

    private readonly InMemoryUserRepository _users = new();

    private ConfirmGmailAddressesLinkedToGoogleMigration Sut() => new(_users);

    private Task<User> GivenPasswordAccountAsync(string email, string provider, string providerEmail) =>
        _users.AddAsync(new User
        {
            Email = email,
            PasswordHash = "hash",
            DisplayName = "Neo",
            Handle = "neo",
            Identities = [new LinkedIdentity { Provider = provider, Subject = "s-1", Email = providerEmail, LinkedAt = LinkedAt }]
        });

    [Fact]
    public void Id_IsStableAndDated() =>
        Assert.Equal("2026-12-22-001-confirm-gmail-addresses-linked-to-google", Sut().Id);

    [Fact]
    public async Task ExecuteAsync_PasswordAccountLinkedToItsOwnGmailAddress_IsConfirmedOnTheDayItWasLinked()
    {
        var user = await GivenPasswordAccountAsync("neo@gmail.com", "google", " Neo@Gmail.com");

        Assert.Equal(1, await Sut().ExecuteAsync());
        Assert.Equal(0, await Sut().ExecuteAsync());

        Assert.Equal(LinkedAt, (await _users.GetByIdAsync(user.Id))!.EmailVerifiedAt);
    }

    [Theory]
    [InlineData("neo@example.com", "google", "neo@example.com")]
    [InlineData("neo@gmail.com", "google", "trinity@gmail.com")]
    [InlineData("neo@gmail.com", "github", "neo@gmail.com")]
    public async Task ExecuteAsync_AddressGoogleDoesNotOwnForThisAccount_StaysUnconfirmed(
        string email, string provider, string providerEmail)
    {
        var user = await GivenPasswordAccountAsync(email, provider, providerEmail);

        Assert.Equal(0, await Sut().ExecuteAsync());

        Assert.Null((await _users.GetByIdAsync(user.Id))!.EmailVerifiedAt);
    }
}
