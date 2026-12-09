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
    private const string ThisWeek = "2026-12-07";
    private const string LastWeek = "2026-11-30";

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

    private static RecordPopcornScoreRequest Run(int score, int seconds = 60, string? week = ThisWeek) =>
        new() { Score = score, Seconds = seconds, Week = week };

    [Fact]
    public async Task Record_KeepsTheBestScoreAndTheBestOfThisWeek()
    {
        var me = await UserAsync("lea");

        await _record.HandleAsync(me.Id, Run(500));
        var result = await _record.HandleAsync(me.Id, Run(300));

        Assert.Equal(ThisWeek, result.Week);
        var mine = Assert.Single(result.Players);
        Assert.True(mine.IsMe);
        Assert.Equal(500, mine.Best);
        Assert.Equal(500, mine.WeekBest);
    }

    [Fact]
    public async Task Record_CountsAScoreFromAnotherWeekOnlyForTheBest()
    {
        var me = await UserAsync("lea");

        var result = await _record.HandleAsync(me.Id, Run(400, week: LastWeek));

        var mine = Assert.Single(result.Players);
        Assert.Equal(400, mine.Best);
        Assert.Equal(0, mine.WeekBest);
    }

    [Fact]
    public async Task Record_StartsTheWeekOnMondayMidnightInParis()
    {
        var me = await UserAsync("lea");
        var sundayLateInParis = await _get.HandleAsync(me.Id);
        _clock.Advance(TimeSpan.FromDays(4) + TimeSpan.FromHours(1));

        var result = await _record.HandleAsync(me.Id, Run(400, week: "2026-12-14"));

        Assert.Equal(ThisWeek, sundayLateInParis.Week);
        Assert.Equal("2026-12-14", result.Week);
        Assert.Equal(400, Assert.Single(result.Players).WeekBest);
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
        await _users.RecordPopcornScoreAsync(groupOwner.Id, 900, LastWeek);
        await _users.RecordPopcornScoreAsync(groupMember.Id, 120, ThisWeek);
        await _users.RecordPopcornScoreAsync(stranger.Id, 5000, ThisWeek);

        var result = await _get.HandleAsync(me.Id);

        Assert.Equal(["ines", "hugo", "jules"], result.Players.Select(player => player.DisplayName));
        Assert.Equal([0, 0, 120], result.Players.Select(player => player.WeekBest));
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
