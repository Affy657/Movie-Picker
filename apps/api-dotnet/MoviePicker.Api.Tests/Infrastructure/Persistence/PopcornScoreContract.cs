using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class PopcornScoreContract
{
    private const string ThisWeek = "2026-12-07";
    private const string NextWeek = "2026-12-14";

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
        Assert.Null(reloaded.PopcornWeek);
        Assert.Equal(0, reloaded.PopcornWeekBest);
        Assert.True(reloaded.Version > user.Version);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_KeepsTheBestScoreOfTheWeek()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 300, ThisWeek);
        await Users.RecordPopcornScoreAsync(user.Id, 200, ThisWeek);
        await Users.RecordPopcornScoreAsync(user.Id, 900, null);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(ThisWeek, reloaded.PopcornWeek);
        Assert.Equal(300, reloaded.PopcornWeekBest);
        Assert.Equal(900, reloaded.PopcornBest);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_StartsANewWeekFromItsFirstScore()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 800, ThisWeek);
        await Users.RecordPopcornScoreAsync(user.Id, 150, NextWeek);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(NextWeek, reloaded.PopcornWeek);
        Assert.Equal(150, reloaded.PopcornWeekBest);
        Assert.Equal(800, reloaded.PopcornBest);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_KeepsTheNewerWeekWhenALateScoreOfTheWeekBeforeArrives()
    {
        var user = await NewUserAsync();

        await Users.RecordPopcornScoreAsync(user.Id, 150, NextWeek);
        await Users.RecordPopcornScoreAsync(user.Id, 800, ThisWeek);

        var reloaded = await ReloadAsync(user);
        Assert.Equal(NextWeek, reloaded.PopcornWeek);
        Assert.Equal(150, reloaded.PopcornWeekBest);
        Assert.Equal(800, reloaded.PopcornBest);
    }

    [Fact]
    public async Task RecordPopcornScoreAsync_IgnoresAnUnknownAccount()
    {
        await Users.RecordPopcornScoreAsync("0123456789abcdef01234567", 100, ThisWeek);

        Assert.Null(await Users.GetByIdAsync("0123456789abcdef01234567"));
    }
}
