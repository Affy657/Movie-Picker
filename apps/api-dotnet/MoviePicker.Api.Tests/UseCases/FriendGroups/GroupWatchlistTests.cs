using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupWatchlistTests : FriendGroupTestBase
{
    private static AddWatchlistItemRequest Title(int tmdbId, string title, MovieMediaType mediaType = MovieMediaType.Movie) => new()
    {
        TmdbId = tmdbId,
        MediaType = mediaType,
        Title = title,
        Year = "2023",
        PosterPath = MovieListTestKit.Poster(tmdbId),
        GenreIds = [18],
        RuntimeMinutes = 124,
        VoteAverage = 7.8
    };

    private async Task<string> GroupAsync() =>
        (await SharedGroupAsync(FriendGroupTestKit.Member)).Id;

    private async Task<Event> HeldNightAsync(string groupId, int tmdbId, DateTimeOffset pickedAt, MovieMediaType mediaType = MovieMediaType.Movie)
    {
        var night = await Kit.Events.AddAsync(new Event
        {
            Title = $"night-{tmdbId}",
            Slug = $"night-{tmdbId}-{pickedAt.Ticks}",
            Date = pickedAt.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
            Time = "21:00",
            CreatorUserId = FriendGroupTestKit.Owner,
            GroupId = groupId,
            CreatedAt = pickedAt,
            UpdatedAt = pickedAt
        });
        var movie = await Kit.Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = "p",
            TmdbId = tmdbId,
            MediaType = mediaType,
            Title = $"Film {tmdbId}",
            Year = "2023",
            CreatedAt = pickedAt
        });
        return await Kit.Events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = pickedAt }],
            ClosedAt = pickedAt.AddHours(3)
        });
    }

    [Fact]
    public async Task AMemberAddsATitle_AndEveryMemberSeesItWithWhoAddedIt()
    {
        var groupId = await GroupAsync();

        var added = await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(976573, "Perfect Days"));

        Assert.True(added.Created);
        Assert.Equal((976573, "Perfect Days", FriendGroupTestKit.Member, "Sam"), (added.Item.TmdbId, added.Item.Title, added.Item.AddedBy?.UserId, added.Item.AddedBy?.DisplayName));
        var seen = await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);
        Assert.Equal((groupId, "Les cinéphiles", FriendGroupRole.Owner), (seen.GroupId, seen.GroupName, seen.Role));
        var item = Assert.Single(seen.Items);
        Assert.Equal(
            (976573, MovieMediaType.Movie, "Perfect Days", "2023", MovieListTestKit.Poster(976573), 124, FriendGroupTestKit.Member, FriendGroupTestKit.Start),
            (item.TmdbId, item.MediaType, item.Title, item.Year, item.PosterPath, item.RuntimeMinutes, item.AddedBy?.UserId, item.CreatedAt));
    }

    [Fact]
    public async Task TheList_ShowsTheLatestAdditionsFirst()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Title(1, "Aftersun"));
        Kit.Clock.Advance(TimeSpan.FromMinutes(5));
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(2, "Past Lives"));

        var seen = await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Equal(["Past Lives", "Aftersun"], seen.Items.Select(item => item.Title));
        Assert.Equal(FriendGroupRole.Member, seen.Role);
    }

    [Fact]
    public async Task AddingATitleAlreadyThere_KeepsTheFirstAuthor_AndCreatesNothing()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Title(42, "Past Lives"));

        var again = await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(42, "Past Lives"));

        Assert.False(again.Created);
        Assert.Equal(FriendGroupTestKit.Owner, again.Item.AddedBy?.UserId);
        Assert.Single((await Kit.Groups.FindAsync(groupId))!.Watchlist);
    }

    [Fact]
    public async Task AFullList_RefusesAnotherTitle()
    {
        var groupId = await GroupAsync();
        for (var tmdbId = 1; tmdbId <= FriendGroup.MaxWatchlistItems; tmdbId++)
            Assert.True(await Kit.Groups.AddWatchlistItemAsync(groupId, new MovieListItem { TmdbId = tmdbId, Title = $"Film {tmdbId}", AddedAt = FriendGroupTestKit.Start }, FriendGroup.MaxWatchlistItems));

        var ex = await Assert.ThrowsAsync<ConflictException>(() =>
            Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(9999, "De trop")));

        Assert.Equal(ErrorCodes.ListFull, ex.Reason);
    }

    [Fact]
    public async Task SomeoneOutsideTheGroup_NeitherReadsNorFillsItsList()
    {
        var groupId = await GroupAsync();

        var read = await Assert.ThrowsAsync<NotFoundException>(() => Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Stranger, groupId));
        var add = await Assert.ThrowsAsync<NotFoundException>(() =>
            Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Stranger, groupId, Title(1, "Aftersun")));

        Assert.Equal(ErrorCodes.GroupNotFound, read.Reason);
        Assert.Equal(ErrorCodes.GroupNotFound, add.Reason);
        Assert.Empty((await Kit.Groups.FindAsync(groupId))!.Watchlist);
    }

    [Fact]
    public async Task WhoAddedATitle_CanRemoveIt()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));

        await Kit.RemoveWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, new MovieListTitle(5, MovieMediaType.Movie));

        Assert.Empty((await Kit.Groups.FindAsync(groupId))!.Watchlist);
    }

    [Fact]
    public async Task TheOwnerOfTheGroup_CanRemoveAnyTitle()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));

        await Kit.RemoveWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, new MovieListTitle(5, MovieMediaType.Movie));

        Assert.Empty((await Kit.Groups.FindAsync(groupId))!.Watchlist);
    }

    [Fact]
    public async Task AnotherMember_CannotRemoveATitleTheyDidNotAdd()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Title(5, "Aftersun"));

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() =>
            Kit.RemoveWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, new MovieListTitle(5, MovieMediaType.Movie)));

        Assert.Equal(ErrorCodes.GroupWatchlistNotYours, ex.Reason);
        Assert.Single((await Kit.Groups.FindAsync(groupId))!.Watchlist);
    }

    [Fact]
    public async Task RemovingATitleThatIsNoLongerThere_IsQuietlyDone()
    {
        var groupId = await GroupAsync();

        await Kit.RemoveWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, new MovieListTitle(5, MovieMediaType.Movie));

        await Assert.ThrowsAsync<NotFoundException>(() =>
            Kit.RemoveWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Stranger, groupId, new MovieListTitle(5, MovieMediaType.Movie)));
    }

    [Fact]
    public async Task ATitleThatWonAGroupNightAfterItWasAdded_LeavesTheList()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(6, "Past Lives"));
        Kit.Clock.Advance(TimeSpan.FromDays(3));
        await HeldNightAsync(groupId, 5, FriendGroupTestKit.Start.AddDays(1));

        var seen = await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Equal(["Past Lives"], seen.Items.Select(item => item.Title));
    }

    [Fact]
    public async Task ATitleSeenTogetherBeforeItWasAdded_StaysInTheList()
    {
        var groupId = await GroupAsync();
        await HeldNightAsync(groupId, 5, FriendGroupTestKit.Start.AddDays(-30));
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));

        var seen = await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Equal(["Aftersun"], seen.Items.Select(item => item.Title));
    }

    [Fact]
    public async Task ATitleSeenTogether_CanBeAddedAgain_ByWhoeverWantsToSeeItAgain()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Title(5, "Aftersun"));
        Kit.Clock.Advance(TimeSpan.FromDays(3));
        await HeldNightAsync(groupId, 5, FriendGroupTestKit.Start.AddDays(1));

        var again = await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));

        Assert.True(again.Created);
        var item = Assert.Single((await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Member, groupId)).Items);
        Assert.Equal((FriendGroupTestKit.Member, FriendGroupTestKit.Start.AddDays(3)), (item.AddedBy?.UserId, item.CreatedAt));
    }

    [Fact]
    public async Task ATitleWonInAGroupNightThatIsStillGoingOn_StaysInTheList()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));
        var tonight = await Kit.Events.AddAsync(new Event
        {
            Title = "Ce soir",
            Slug = "ce-soir",
            Date = "2026-11-13",
            Time = "19:30",
            CreatorUserId = FriendGroupTestKit.Owner,
            GroupId = groupId,
            CreatedAt = FriendGroupTestKit.Start,
            UpdatedAt = FriendGroupTestKit.Start
        });
        var movie = await Kit.Movies.InsertAsync(new Movie { EventId = tonight.Id, ParticipantId = "p", TmdbId = 5, Title = "Aftersun", CreatedAt = FriendGroupTestKit.Start });
        await Kit.Events.UpdateAsync(tonight with { Winners = [new EventWinner { MovieId = movie.Id, PickedAt = FriendGroupTestKit.Start }] });

        var seen = await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Equal(["Aftersun"], seen.Items.Select(item => item.Title));
    }

    [Fact]
    public async Task TheAuthorOfATitleWhoseAccountIsGone_IsShownAsNobody()
    {
        var groupId = await GroupAsync();
        await Kit.Groups.AddWatchlistItemAsync(groupId, new MovieListItem { TmdbId = 9, Title = "Orphelin", AddedAt = FriendGroupTestKit.Start, AddedByUserId = null }, FriendGroup.MaxWatchlistItems);

        var item = Assert.Single((await Kit.GetWatchlistHandler().HandleAsync(FriendGroupTestKit.Member, groupId)).Items);

        Assert.Null(item.AddedBy);
    }

    [Fact]
    public async Task MyGroupsLists_SayWhichOnesHoldATitle_ForTheAddToListMenu()
    {
        var first = await GroupAsync();
        var second = (await Kit.CreateAsync("Famille", FriendGroupTestKit.Member)).Id;
        await Kit.CreateAsync("Pas le mien", FriendGroupTestKit.Stranger);
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, first, Title(5, "Aftersun"));
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, first, Title(6, "Past Lives"));

        var lists = await Kit.ListWatchlistsHandler().HandleAsync(FriendGroupTestKit.Member, new MovieListTitle(5, MovieMediaType.Movie));

        Assert.Equal(
            [(first, "Les cinéphiles", 2, true), (second, "Famille", 0, false)],
            lists.Items.Select(list => (list.GroupId, list.GroupName, list.ItemCount, list.ContainsMovie)).OrderBy(list => list.Item2 == "Famille"));
    }

    [Fact]
    public async Task MyGroupsLists_DoNotCountTitlesAlreadySeenTogether()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Title(5, "Aftersun"));
        Kit.Clock.Advance(TimeSpan.FromDays(3));
        await HeldNightAsync(groupId, 5, FriendGroupTestKit.Start.AddDays(1));

        var lists = await Kit.ListWatchlistsHandler().HandleAsync(FriendGroupTestKit.Member, new MovieListTitle(5, MovieMediaType.Movie));

        var list = Assert.Single(lists.Items);
        Assert.Equal((0, false), (list.ItemCount, list.ContainsMovie));
    }

    [Fact]
    public async Task DeletingTheGroup_TakesItsListAlong()
    {
        var groupId = await GroupAsync();
        await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Member, groupId, Title(5, "Aftersun"));

        await Kit.DeleteHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Null(await Kit.Groups.FindAsync(groupId));
    }
}
