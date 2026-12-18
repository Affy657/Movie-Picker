using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class FriendGroupWatchlistContract
{
    private static readonly DateTimeOffset Now = new(2026, 12, 1, 12, 0, 0, TimeSpan.Zero);

    protected abstract IFriendGroupRepository Groups { get; }

    private static string NewUserId() => Guid.NewGuid().ToString("N")[..24];

    private async Task<FriendGroup> GroupAsync(string owner, params string[] members)
    {
        var group = await Groups.AddAsync(new FriendGroup
        {
            OwnerId = owner,
            Name = "Les jeudis ciné",
            CreatedAt = Now,
            UpdatedAt = Now
        });
        foreach (var member in members)
        {
            Assert.True(await Groups.AddInvitationAsync(group.Id, new FriendGroupInvitation(member, Now), FriendGroup.MaxMembers));
            Assert.True(await Groups.AcceptInvitationAsync(group.Id, new FriendGroupMember(member, Now)));
        }

        return (await Groups.FindAsync(group.Id))!;
    }

    private static MovieListItem Title(int tmdbId, string? addedBy, MovieMediaType mediaType = MovieMediaType.Movie) => new()
    {
        TmdbId = tmdbId,
        MediaType = mediaType,
        Title = $"Film {tmdbId}",
        Year = "2023",
        PosterPath = $"/posters/{tmdbId}.jpg",
        VoteAverage = 7.8,
        RuntimeMinutes = 124,
        GenreIds = [18, 10749],
        AddedAt = Now.AddMinutes(tmdbId % 60),
        AddedByUserId = addedBy
    };

    [Fact]
    public async Task NewGroup_HasAnEmptyWatchlist()
    {
        var group = await GroupAsync(NewUserId());

        Assert.Empty(group.Watchlist);
    }

    [Fact]
    public async Task AddWatchlistItem_StoresEveryFieldOfTheTitle()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        var title = Title(976573, owner);

        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, title, FriendGroup.MaxWatchlistItems));

        var stored = Assert.Single((await Groups.FindAsync(group.Id))!.Watchlist);
        Assert.Equal(
            (title.TmdbId, title.MediaType, title.Title, title.Year, title.PosterPath, title.VoteAverage, title.RuntimeMinutes, title.AddedAt, title.AddedByUserId),
            (stored.TmdbId, stored.MediaType, stored.Title, stored.Year, stored.PosterPath, stored.VoteAverage, stored.RuntimeMinutes, stored.AddedAt, stored.AddedByUserId));
        Assert.Equal(title.GenreIds, stored.GenreIds);
    }

    [Fact]
    public async Task ListWithWatchlist_ListsOnlyTheGroupsWhoseListHoldsATitle()
    {
        var owner = NewUserId();
        var keeping = await GroupAsync(owner);
        var empty = await GroupAsync(owner);
        Assert.True(await Groups.AddWatchlistItemAsync(keeping.Id, Title(1, owner), FriendGroup.MaxWatchlistItems));

        var listed = (await Groups.ListWithWatchlistAsync()).Select(group => group.Id).ToList();

        Assert.Contains(keeping.Id, listed);
        Assert.DoesNotContain(empty.Id, listed);
    }

    [Fact]
    public async Task AddWatchlistItem_KeepsTheOrderOfAddition()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);

        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(1, owner), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(2, owner), FriendGroup.MaxWatchlistItems));

        Assert.Equal([1, 2], (await Groups.FindAsync(group.Id))!.Watchlist.Select(item => item.TmdbId));
    }

    [Fact]
    public async Task AddWatchlistItem_RefusesATitleAlreadyThere_ButNotTheSameIdAsASeries()
    {
        var owner = NewUserId();
        var member = NewUserId();
        var group = await GroupAsync(owner, member);
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(42, owner), FriendGroup.MaxWatchlistItems));

        Assert.False(await Groups.AddWatchlistItemAsync(group.Id, Title(42, member), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(42, member, MovieMediaType.Tv), FriendGroup.MaxWatchlistItems));

        var stored = (await Groups.FindAsync(group.Id))!.Watchlist;
        Assert.Equal(2, stored.Count);
        Assert.Equal(owner, stored.Single(item => item.MediaType == MovieMediaType.Movie).AddedByUserId);
    }

    [Fact]
    public async Task AddWatchlistItem_IsRefusedOnceTheListIsFull()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(1, owner), 2));
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(2, owner), 2));

        Assert.False(await Groups.AddWatchlistItemAsync(group.Id, Title(3, owner), 2));

        Assert.Equal(2, (await Groups.FindAsync(group.Id))!.Watchlist.Count);
    }

    [Fact]
    public async Task AddWatchlistItem_IsRefusedForAnUnknownGroup()
    {
        Assert.False(await Groups.AddWatchlistItemAsync(NewUserId(), Title(1, NewUserId()), FriendGroup.MaxWatchlistItems));
    }

    [Fact]
    public async Task RemoveWatchlistItem_RemovesOnlyThatTitle()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(7, owner), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(7, owner, MovieMediaType.Tv), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(8, owner), FriendGroup.MaxWatchlistItems));

        Assert.True(await Groups.RemoveWatchlistItemAsync(group.Id, new MovieListTitle(7, MovieMediaType.Movie)));

        Assert.Equal(
            [(7, MovieMediaType.Tv), (8, MovieMediaType.Movie)],
            (await Groups.FindAsync(group.Id))!.Watchlist.Select(item => (item.TmdbId, item.MediaType)));
    }

    [Fact]
    public async Task RemoveWatchlistItem_ReportsATitleThatIsNotThere()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);

        Assert.False(await Groups.RemoveWatchlistItemAsync(group.Id, new MovieListTitle(7, MovieMediaType.Movie)));
    }

    [Fact]
    public async Task Watchlist_SurvivesARenameAndAMemberLeaving()
    {
        var owner = NewUserId();
        var member = NewUserId();
        var group = await GroupAsync(owner, member);
        Assert.True(await Groups.AddWatchlistItemAsync(group.Id, Title(5, member), FriendGroup.MaxWatchlistItems));

        await Groups.RenameAsync(owner, group.Id, "Les vendredis ciné", Now);
        Assert.True(await Groups.RemoveMemberAsync(group.Id, member, disableInviteLink: false));

        var stored = Assert.Single((await Groups.FindAsync(group.Id))!.Watchlist);
        Assert.Equal(member, stored.AddedByUserId);
    }

    [Fact]
    public async Task RemoveFromOthersGroups_ForgetsWhoAddedTheirTitles_EvenInAGroupAlreadyLeft()
    {
        var owner = NewUserId();
        var leaving = NewUserId();
        var other = NewUserId();
        var current = await GroupAsync(owner, leaving, other);
        var formerOwner = NewUserId();
        var former = await GroupAsync(formerOwner, leaving);
        Assert.True(await Groups.AddWatchlistItemAsync(current.Id, Title(1, leaving), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(current.Id, Title(2, other), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(former.Id, Title(3, leaving), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.RemoveMemberAsync(former.Id, leaving, disableInviteLink: false));

        await Groups.RemoveFromOthersGroupsAsync(leaving);

        var kept = (await Groups.FindAsync(current.Id))!.Watchlist;
        Assert.Equal([null, other], kept.Select(item => item.AddedByUserId));
        Assert.Null(Assert.Single((await Groups.FindAsync(former.Id))!.Watchlist).AddedByUserId);
    }

    [Fact]
    public async Task ListWithWatchlistItemsAddedBy_FindsEveryGroupHoldingTheirTitles_EvenOnesTheyLeft()
    {
        var owner = NewUserId();
        var author = NewUserId();
        var joined = await GroupAsync(owner, author);
        var left = await GroupAsync(owner, author);
        var own = await GroupAsync(author);
        var unrelated = await GroupAsync(owner, author);
        Assert.True(await Groups.AddWatchlistItemAsync(joined.Id, Title(1, author), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(left.Id, Title(2, author), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(own.Id, Title(3, author), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.AddWatchlistItemAsync(unrelated.Id, Title(4, owner), FriendGroup.MaxWatchlistItems));
        Assert.True(await Groups.RemoveMemberAsync(left.Id, author, disableInviteLink: false));

        var found = await Groups.ListWithWatchlistItemsAddedByAsync(author);

        Assert.Equal(
            new[] { joined.Id, left.Id, own.Id }.Order(StringComparer.Ordinal),
            found.Select(group => group.Id).Order(StringComparer.Ordinal));
        Assert.Empty(await Groups.ListWithWatchlistItemsAddedByAsync(NewUserId()));
    }
}
