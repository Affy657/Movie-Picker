using MoviePicker.Api.Application.UseCases.FriendGroupWatchlist;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupSharedWishesTests : FriendGroupTestBase
{
    private const string Third = "third-1";

    private async Task<string> GroupAsync()
    {
        await Kit.PersonAsync(Third, "Noé");
        return (await SharedGroupAsync(FriendGroupTestKit.Member, Third)).Id;
    }

    private Task<bool> WantsAsync(string userId, int tmdbId, DateTimeOffset? addedAt = null, MovieMediaType mediaType = MovieMediaType.Movie) =>
        Kit.Watchlists.AddAsync(new WatchlistItem
        {
            Id = $"{userId}-{tmdbId}",
            UserId = userId,
            TmdbId = tmdbId,
            MediaType = mediaType,
            Title = $"Film {tmdbId}",
            Year = "2024",
            PosterPath = MovieListTestKit.Poster(tmdbId),
            VoteAverage = 7.5,
            RuntimeMinutes = 110,
            GenreIds = [18],
            CreatedAt = addedAt ?? FriendGroupTestKit.Start
        });

    private async Task HidesWatchlistAsync(string userId)
    {
        var user = (await Kit.Users.GetByIdAsync(userId))!;
        await Kit.Users.UpdateAsync(user with { IsWatchlistPublic = false });
    }

    private async Task HidesProfileAsync(string userId)
    {
        var user = (await Kit.Users.GetByIdAsync(userId))!;
        await Kit.Users.UpdateAsync(user with { IsProfilePublic = false });
    }

    [Fact]
    public async Task ATitleInTheListsOfSeveralMembers_IsAWish_MostWantedFirst_WithWhoWantsIt()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await WantsAsync(FriendGroupTestKit.Owner, 20);
        await WantsAsync(FriendGroupTestKit.Member, 20);
        await WantsAsync(Third, 20);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Equal([20, 10], wishes.Items.Select(item => item.TmdbId));
        var first = wishes.Items[0];
        Assert.Equal(
            (MovieMediaType.Movie, "Film 20", "2024", MovieListTestKit.Poster(20), 7.5, 110, false),
            (first.MediaType, first.Title, first.Year, first.PosterPath, first.VoteAverage, first.RuntimeMinutes, first.InGroupWatchlist));
        Assert.Equal([18], first.GenreIds);
        Assert.Equal(
            new[] { FriendGroupTestKit.Owner, FriendGroupTestKit.Member, Third }.Order(StringComparer.Ordinal),
            first.MemberIds.Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task WhoWantsAWish_FollowsTheOrderOfTheGroup_AndEqualWishesTheirTmdbId()
    {
        var groupId = await GroupAsync();
        await WantsAsync(Third, 20);
        await WantsAsync(FriendGroupTestKit.Member, 20);
        await WantsAsync(FriendGroupTestKit.Owner, 20);
        await WantsAsync(Third, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await WantsAsync(FriendGroupTestKit.Owner, 10);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Equal([10, 20], wishes.Items.Select(item => item.TmdbId));
        Assert.All(wishes.Items, item =>
            Assert.Equal([FriendGroupTestKit.Owner, FriendGroupTestKit.Member, Third], item.MemberIds));
    }

    [Fact]
    public async Task ATitleWantedByOneMemberOnly_IsNoWish()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 11);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Empty(wishes.Items);
    }

    [Fact]
    public async Task APrivateWatchlist_IsNotCounted()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await WantsAsync(FriendGroupTestKit.Owner, 20);
        await WantsAsync(FriendGroupTestKit.Member, 20);
        await WantsAsync(Third, 20);
        await HidesWatchlistAsync(Third);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(Third, groupId);

        Assert.Equal([10, 20], wishes.Items.Select(item => item.TmdbId).Order());
        Assert.DoesNotContain(wishes.Items, item => item.MemberIds.Contains(Third));
    }

    [Fact]
    public async Task TheWatchlistOfAPrivateProfile_IsNotCounted()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await WantsAsync(FriendGroupTestKit.Owner, 20);
        await WantsAsync(FriendGroupTestKit.Member, 20);
        await WantsAsync(Third, 20);
        await HidesProfileAsync(Third);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(Third, groupId);

        Assert.Equal([10, 20], wishes.Items.Select(item => item.TmdbId).Order());
        Assert.DoesNotContain(wishes.Items, item => item.MemberIds.Contains(Third));
    }

    [Fact]
    public async Task TheWatchlistOfSomeoneOutsideTheGroup_IsNotCounted()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Stranger, 10);
        await WantsAsync(FriendGroupTestKit.Invitee, 10);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Empty(wishes.Items);
    }

    [Fact]
    public async Task AWishAlreadyInTheGroupList_IsFlagged()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await Kit.Groups.AddWatchlistItemAsync(groupId, new MovieListItem { TmdbId = 10, Title = "Film 10", AddedAt = FriendGroupTestKit.Start }, FriendGroup.MaxWatchlistItems);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.True(Assert.Single(wishes.Items).InGroupWatchlist);
    }

    [Fact]
    public async Task AWishAlreadyInTheGroupList_ComesAfterTheOnesStillToAdd_EvenMoreWanted()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await WantsAsync(Third, 10);
        await WantsAsync(FriendGroupTestKit.Owner, 20);
        await WantsAsync(FriendGroupTestKit.Member, 20);
        await Kit.Groups.AddWatchlistItemAsync(groupId, new MovieListItem { TmdbId = 10, Title = "Film 10", AddedAt = FriendGroupTestKit.Start }, FriendGroup.MaxWatchlistItems);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Equal([(20, false), (10, true)], wishes.Items.Select(item => (item.TmdbId, item.InGroupWatchlist)));
    }

    [Fact]
    public async Task ATitleTheGroupAlreadyWatchedTogether_IsLeftOut()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10);
        await WantsAsync(FriendGroupTestKit.Owner, 20);
        await WantsAsync(FriendGroupTestKit.Member, 20);
        await HeldNightAsync(groupId, 10, FriendGroupTestKit.Start.AddDays(-3));

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Equal([20], wishes.Items.Select(item => item.TmdbId));
    }

    [Fact]
    public async Task AMovieAndASeriesWithTheSameTmdbId_AreDifferentWishes()
    {
        var groupId = await GroupAsync();
        await WantsAsync(FriendGroupTestKit.Owner, 10);
        await WantsAsync(FriendGroupTestKit.Member, 10, mediaType: MovieMediaType.Tv);

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Empty(wishes.Items);
    }

    [Fact]
    public async Task EqualWishes_ShowTheLatestAddedFirst_AndTheListStopsAtItsCap()
    {
        var groupId = await GroupAsync();
        var count = GetGroupSharedWishesHandler.MaxShown + 2;
        for (var tmdbId = 1; tmdbId <= count; tmdbId++)
        {
            await WantsAsync(FriendGroupTestKit.Owner, tmdbId, FriendGroupTestKit.Start.AddMinutes(tmdbId));
            await WantsAsync(FriendGroupTestKit.Member, tmdbId, FriendGroupTestKit.Start);
        }

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Equal(
            Enumerable.Range(3, GetGroupSharedWishesHandler.MaxShown).Reverse(),
            wishes.Items.Select(item => item.TmdbId));
    }

    [Fact]
    public async Task EveryWishIsListed_ForThePageThatShowsThemAll()
    {
        var groupId = await GroupAsync();
        const int count = 40;
        for (var tmdbId = 1; tmdbId <= count; tmdbId++)
        {
            await WantsAsync(FriendGroupTestKit.Owner, tmdbId);
            await WantsAsync(FriendGroupTestKit.Member, tmdbId);
        }

        var wishes = await Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Equal(count, wishes.Items.Count);
    }

    [Fact]
    public async Task SomeoneOutsideTheGroup_CannotReadItsWishes()
    {
        var groupId = await GroupAsync();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            Kit.SharedWishesHandler().HandleAsync(FriendGroupTestKit.Stranger, groupId));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
    }

    private async Task HeldNightAsync(string groupId, int tmdbId, DateTimeOffset pickedAt)
    {
        var night = await Kit.Events.AddAsync(new Event
        {
            Title = $"night-{tmdbId}",
            Slug = $"night-{tmdbId}",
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
            Title = $"Film {tmdbId}",
            Year = "2024",
            CreatedAt = pickedAt
        });
        await Kit.Events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = pickedAt }],
            ClosedAt = pickedAt.AddHours(3)
        });
    }
}
