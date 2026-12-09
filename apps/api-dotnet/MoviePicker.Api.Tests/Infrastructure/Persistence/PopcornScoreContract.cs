using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class PopcornScoreContract
{
    private const string Today = "2026-12-09";
    private const string Tomorrow = "2026-12-10";

    protected abstract IUserRepository Users { get; }

    private async Task<User> NewUserAsync()
    {
        var suffix = Guid.NewGuid().ToString("N")[..10];
        return await Users.AddAsync(new User
        {
            Email = $"popcorn-{suffix}@test.local",
            PasswordHash = "hash",
            DisplayName = "Léa Moreau",
            Handle = $"lea{suffix}"
        });
    }

    private async Task<User> ReloadAsync(User user) => (await Users.GetByIdAsync(user.Id))!;

    [Fact]
    public async Task RecordPopcornScoreAsync_KeepsTheBestScoreOfAllTime()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 420, null);
        await Users.RecordPopcornScoreAsync(user.Id, 300, null);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(420, reloaded.PopcornBest);
        Assert.Null(reloaded.PopcornDay);
        Assert.Equal(0, reloaded.PopcornDayBest);
        Assert.True(reloaded.Version > user.Version);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_KeepsTheBestScoreOfTheDay()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 300, Today);
        await Users.RecordPopcornScoreAsync(user.Id, 200, Today);
        await Users.RecordPopcornScoreAsync(user.Id, 900, null);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(Today, reloaded.PopcornDay);
        Assert.Equal(300, reloaded.PopcornDayBest);
        Assert.Equal(900, reloaded.PopcornBest);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_StartsANewDayFromItsFirstScore()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 800, Today);
        await Users.RecordPopcornScoreAsync(user.Id, 150, Tomorrow);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(Tomorrow, reloaded.PopcornDay);
        Assert.Equal(150, reloaded.PopcornDayBest);
        Assert.Equal(800, reloaded.PopcornBest);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_KeepsTheNewerDayWhenALateScoreOfTheDayBeforeArrives()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 150, Tomorrow);
        await Users.RecordPopcornScoreAsync(user.Id, 800, Today);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(Tomorrow, reloaded.PopcornDay);
        Assert.Equal(150, reloaded.PopcornDayBest);
        Assert.Equal(800, reloaded.PopcornBest);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_IgnoresAnUnknownAccount()
    {
        await Users.RecordPopcornScoreAsync("0123456789abcdef01234567", 100, Today);

        Assert.Null(await Users.GetByIdAsync("0123456789abcdef01234567"));
    }
}
