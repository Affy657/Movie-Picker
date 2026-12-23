using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Watchers;

public sealed class GetFriendsWatchedHandlerTests
{
    private readonly WatchersWorld _world = new();

    private GetFriendsWatchedHandler CreateSut() =>
        new(_world.Follows, _world.Groups, _world.Users, _world.TitleWatchers());

    private Task<FriendGroup> GroupAsync(string ownerId, params string[] memberIds) =>
        _world.Groups.AddAsync(new FriendGroup
        {
            OwnerId = ownerId,
            Name = "Le groupe",
            Members = memberIds.Select(id => new FriendGroupMember(id, WatchersWorld.Now.AddDays(-30))).ToList(),
            CreatedAt = WatchersWorld.Now.AddDays(-30),
            UpdatedAt = WatchersWorld.Now.AddDays(-30),
        });

    [Fact]
    public async Task HandleAsync_ListsTheAccountsIFollowAndMyGroupMatesWhoSawTheFilm()
    {
        var me = await _world.UserAsync("Sam");
        var followed = await _world.UserAsync("Lea");
        var groupOwner = await _world.UserAsync("Tom");
        var groupMate = await _world.UserAsync("Ines");
        var stranger = await _world.UserAsync("Zoe");
        await _world.Follows.FollowAsync(me.Id, followed.Id);
        await GroupAsync(groupOwner.Id, me.Id, groupMate.Id);
        await _world.WatchedElsewhereAsync(me.Id);
        await _world.WatchedElsewhereAsync(followed.Id);
        await _world.WatchedElsewhereAsync(groupMate.Id);
        await _world.WatchedElsewhereAsync(stranger.Id);
        await _world.WatchedTogetherAsync("2026-09-01", [("Tom", groupOwner.Id), ("Zoé", stranger.Id)]);

        var result = await CreateSut().HandleAsync(me.Id, WatchersWorld.Inception, MovieMediaType.Movie);

        Assert.Equal(["ines", "lea", "tom"], result.Friends.Select(friend => friend.Handle));
        var lea = result.Friends[1];
        Assert.Equal("Lea", lea.DisplayName);
        Assert.Equal("avatar-lea", lea.AvatarId);
    }

    [Fact]
    public async Task HandleAsync_GivesEachFriendsRating_TheNightRatingFirst()
    {
        var me = await _world.UserAsync("Sam");
        var lea = await _world.UserAsync("Lea");
        var tom = await _world.UserAsync("Tom");
        var ines = await _world.UserAsync("Ines");
        foreach (var friend in new[] { lea, tom, ines })
            await _world.Follows.FollowAsync(me.Id, friend.Id);
        var night = await _world.WatchedTogetherAsync("2026-09-01", [("Léa", lea.Id), ("Tom", tom.Id)]);
        await _world.RateAsync(night, lea.Id, 9);
        await _world.WatchedElsewhereAsync(lea.Id, rating: 4);
        await _world.WatchedElsewhereAsync(tom.Id, rating: 6);
        await _world.WatchedElsewhereAsync(ines.Id, rating: 7);

        var result = await CreateSut().HandleAsync(me.Id, WatchersWorld.Inception, MovieMediaType.Movie);

        Assert.Equal(
            [("ines", (int?)7), ("lea", 9), ("tom", 6)],
            result.Friends.Select(friend => (friend.Handle, friend.Rating)));
    }

    [Fact]
    public async Task HandleAsync_LeavesOutASuspendedFriend()
    {
        var me = await _world.UserAsync("Sam");
        var spammer = await _world.UserAsync("Spammer");
        await _world.Follows.FollowAsync(me.Id, spammer.Id);
        await _world.WatchedElsewhereAsync(spammer.Id);
        await _world.Users.UpdateAsync(spammer with { Suspension = new AccountSuspension(DateTimeOffset.UnixEpoch, ModerationRule.SpamOrBot) });

        var result = await CreateSut().HandleAsync(me.Id, WatchersWorld.Inception, MovieMediaType.Movie);

        Assert.Empty(result.Friends);
    }

    [Fact]
    public async Task HandleAsync_LeavesOutFriendsWhoKeepTheirWatchedFilmsPrivate_AndOtherTitles()
    {
        var me = await _world.UserAsync("Sam");
        var hidden = await _world.UserAsync("Hidden", watchedPublic: false);
        var closed = await _world.UserAsync("Closed", profilePublic: false);
        var series = await _world.UserAsync("Series");
        foreach (var friend in new[] { hidden, closed, series })
            await _world.Follows.FollowAsync(me.Id, friend.Id);
        await _world.WatchedElsewhereAsync(hidden.Id);
        await _world.WatchedElsewhereAsync(closed.Id);
        await _world.WatchedElsewhereAsync(series.Id, mediaType: MovieMediaType.Tv);

        var result = await CreateSut().HandleAsync(me.Id, WatchersWorld.Inception, MovieMediaType.Movie);

        Assert.Empty(result.Friends);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    public async Task HandleAsync_InvalidTmdbId_AnswersNoFriend(int tmdbId)
    {
        var me = await _world.UserAsync("Sam");

        var result = await CreateSut().HandleAsync(me.Id, tmdbId, MovieMediaType.Movie);

        Assert.Empty(result.Friends);
    }
}
