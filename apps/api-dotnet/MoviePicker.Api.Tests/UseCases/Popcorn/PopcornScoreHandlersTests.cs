using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Popcorn;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Popcorn;

public sealed class PopcornScoreHandlersTests
{
    private const string Today = "2026-12-09";
    private const string Yesterday = "2026-12-08";

    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryFollowRepository _follows = new();
    private readonly InMemoryFriendGroupRepository _groups = new();
    private readonly MovableClock _clock = new(new DateTimeOffset(2026, 12, 9, 22, 30, 0, TimeSpan.Zero));
    private readonly GetPopcornScoresHandler _get;
    private readonly RecordPopcornScoreHandler _record;

    public PopcornScoreHandlersTests()
    {
        _get = new GetPopcornScoresHandler(_users, _follows, _groups, _clock);
        _record = new RecordPopcornScoreHandler(_users, _get, _clock);
    }

    private async Task<User> UserAsync(string handle, bool isPublic = true) =>
        await _users.AddAsync(new User
        {
            Email = $"{handle}@test.local",
            PasswordHash = "hash",
            DisplayName = handle,
            Handle = handle,
            IsProfilePublic = isPublic
        });

    private static RecordPopcornScoreRequest Run(int score, int seconds = 60, string? day = Today) =>
        new() { Score = score, Seconds = seconds, Day = day };

    [Fact]
    public async Task Record_KeepsTheBestScoreAndTheBestOfToday()
    {
        var me = await UserAsync("lea");

        await _record.HandleAsync(me.Id, Run(500));
        var result = await _record.HandleAsync(me.Id, Run(300));

        Assert.Equal(Today, result.Day);
        var mine = Assert.Single(result.Players);
        Assert.True(mine.IsMe);
        Assert.Equal(500, mine.Best);
        Assert.Equal(500, mine.DayBest);
    }

    [Fact]
    public async Task Record_CountsAScoreFromAnotherDayOnlyForTheBest()
    {
        var me = await UserAsync("lea");

        var result = await _record.HandleAsync(me.Id, Run(400, day: Yesterday));

        var mine = Assert.Single(result.Players);
        Assert.Equal(400, mine.Best);
        Assert.Equal(0, mine.DayBest);
    }

    [Fact]
    public async Task Record_UsesTheParisDayAfterMidnightUtcOffset()
    {
        var me = await UserAsync("lea");
        _clock.Advance(TimeSpan.FromHours(1));

        var result = await _record.HandleAsync(me.Id, Run(400, day: "2026-12-10"));

        Assert.Equal("2026-12-10", result.Day);
        Assert.Equal(400, Assert.Single(result.Players).DayBest);
    }

    [Fact]
    public async Task Record_RefusesAScoreThatTheRunCouldNotReach()
    {
        var me = await UserAsync("lea");

        var error = await Assert.ThrowsAsync<BadRequestException>(() => _record.HandleAsync(me.Id, Run(50_000, seconds: 10)));

        Assert.Equal(ErrorCodes.PopcornScoreImplausible, error.Reason);
        Assert.Equal(0, (await _users.GetByIdAsync(me.Id))!.PopcornBest);
    }

    [Fact]
    public async Task Record_RefusesMoreThanTopSpeedAndEveryKernelCanGive()
    {
        var me = await UserAsync("lea");

        var error = await Assert.ThrowsAsync<BadRequestException>(() => _record.HandleAsync(me.Id, Run(18_000, seconds: 60)));

        Assert.Equal(ErrorCodes.PopcornScoreImplausible, error.Reason);
    }

    [Fact]
    public async Task Record_RefusesADeletedAccount()
    {
        var error = await Assert.ThrowsAsync<NotFoundException>(() => _record.HandleAsync("0123456789abcdef01234567", Run(100)));

        Assert.Equal(ErrorCodes.UserNotFound, error.Reason);
    }

    [Fact]
    public async Task Get_ListsFollowedAccountsAndGroupMembersWhoHavePlayed()
    {
        var me = await UserAsync("lea");
        var followed = await UserAsync("hugo");
        var groupOwner = await UserAsync("ines");
        var groupMember = await UserAsync("jules");
        var neverPlayed = await UserAsync("karim");
        var stranger = await UserAsync("lou");
        await _follows.FollowAsync(me.Id, followed.Id);
        await _follows.FollowAsync(me.Id, neverPlayed.Id);
        await _follows.FollowAsync(me.Id, groupMember.Id);
        await _groups.AddAsync(new FriendGroup
        {
            Id = "group-1",
            OwnerId = groupOwner.Id,
            Name = "Les cinéphiles",
            Members = [new FriendGroupMember(me.Id, _clock.GetUtcNow()), new FriendGroupMember(groupMember.Id, _clock.GetUtcNow())]
        });
        await _users.RecordPopcornScoreAsync(followed.Id, 300, null);
        await _users.RecordPopcornScoreAsync(groupOwner.Id, 900, Yesterday);
        await _users.RecordPopcornScoreAsync(groupMember.Id, 120, Today);
        await _users.RecordPopcornScoreAsync(stranger.Id, 5000, Today);

        var result = await _get.HandleAsync(me.Id);

        Assert.Equal(["ines", "hugo", "jules"], result.Players.Select(player => player.DisplayName));
        Assert.Equal([0, 0, 120], result.Players.Select(player => player.DayBest));
        Assert.DoesNotContain(result.Players, player => player.IsMe);
    }

    [Fact]
    public async Task Get_ShowsTheHandleOfPublicProfilesOnly()
    {
        var me = await UserAsync("lea");
        var open = await UserAsync("hugo");
        var hidden = await UserAsync("ines", isPublic: false);
        await _follows.FollowAsync(me.Id, open.Id);
        await _follows.FollowAsync(me.Id, hidden.Id);
        await _users.RecordPopcornScoreAsync(open.Id, 300, null);
        await _users.RecordPopcornScoreAsync(hidden.Id, 200, null);

        var result = await _get.HandleAsync(me.Id);

        Assert.Equal("hugo", result.Players.Single(player => player.DisplayName == "hugo").Handle);
        Assert.Null(result.Players.Single(player => player.DisplayName == "ines").Handle);
    }

    [Fact]
    public async Task Get_RefusesADeletedAccount()
    {
        var error = await Assert.ThrowsAsync<NotFoundException>(() => _get.HandleAsync("0123456789abcdef01234567"));

        Assert.Equal(ErrorCodes.UserNotFound, error.Reason);
    }
}
