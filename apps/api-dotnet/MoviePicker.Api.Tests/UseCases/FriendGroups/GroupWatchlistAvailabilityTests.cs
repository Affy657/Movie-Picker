using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupWatchlistAvailabilityTests : FriendGroupTestBase
{
    private static AddWatchlistItemRequest Title(int tmdbId) => new()
    {
        TmdbId = tmdbId,
        MediaType = MovieMediaType.Movie,
        Title = $"Film {tmdbId}",
        Year = "2023",
        PosterPath = MovieListTestKit.Poster(tmdbId)
    };

    private async Task<string> GroupWithTitlesAsync(params int[] tmdbIds)
    {
        var groupId = (await SharedGroupAsync(FriendGroupTestKit.Member)).Id;
        foreach (var tmdbId in tmdbIds)
            await Kit.AddWatchlistItemHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Title(tmdbId));
        return groupId;
    }

    [Fact]
    public async Task AMember_GetsThePlatformsOfTheTitlesOnTheList()
    {
        var groupId = await GroupWithTitlesAsync(1, 2);
        IReadOnlyCollection<(int TmdbId, MovieMediaType MediaType)>? requested = null;
        Kit.Tmdb.Setup(t => t.GetEnrichmentsAsync(It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(), "FR", It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .Callback<IReadOnlyCollection<(int TmdbId, MovieMediaType MediaType)>, string, CatalogLanguage, CancellationToken>((keys, _, _, _) => requested = keys)
            .ReturnsAsync(new Dictionary<(int TmdbId, MovieMediaType MediaType), TmdbMovieEnrichment?>
            {
                [(1, MovieMediaType.Movie)] = new TmdbMovieEnrichment(
                    7.5,
                    [new TmdbWatchProviderOffer(8, "Netflix", "/n.png", "flatrate")],
                    "https://www.themoviedb.org/movie/1/watch?locale=FR",
                    112),
                [(2, MovieMediaType.Movie)] = null
            });

        var result = await Kit.GetWatchlistAvailabilityHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Equal([(1, MovieMediaType.Movie), (2, MovieMediaType.Movie)], requested!.OrderBy(key => key.TmdbId).ToArray());
        var first = Assert.Single(result.Items, item => item.TmdbId == 1);
        Assert.Equal(("Netflix", "flatrate"), (Assert.Single(first.WatchProviders).Name, first.WatchProviders[0].Type));
        Assert.Empty(Assert.Single(result.Items, item => item.TmdbId == 2).WatchProviders);
        Assert.False(result.Partial);
        Assert.False(result.HasMore);
    }

    [Fact]
    public async Task ATitleTmdbCannotResolve_MakesTheAnswerPartial()
    {
        var groupId = await GroupWithTitlesAsync(1, 2);
        Kit.Tmdb.Setup(t => t.GetEnrichmentsAsync(It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(), "FR", It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Dictionary<(int TmdbId, MovieMediaType MediaType), TmdbMovieEnrichment?>
            {
                [(1, MovieMediaType.Movie)] = new TmdbMovieEnrichment(7.5, [], null, 112)
            });

        var result = await Kit.GetWatchlistAvailabilityHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);

        Assert.Equal(1, Assert.Single(result.Items).TmdbId);
        Assert.True(result.Partial);
    }

    [Fact]
    public async Task AStranger_IsTurnedAwayWithoutCallingTmdb()
    {
        var groupId = await GroupWithTitlesAsync(1);

        var error = await Assert.ThrowsAsync<NotFoundException>(() =>
            Kit.GetWatchlistAvailabilityHandler().HandleAsync(FriendGroupTestKit.Stranger, groupId));

        Assert.Equal(ErrorCodes.GroupNotFound, error.Reason);
        Kit.Tmdb.Verify(t => t.GetEnrichmentsAsync(It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(), It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task WithoutTmdbCredentials_NothingIsLookedUp()
    {
        var groupId = await GroupWithTitlesAsync(1);

        var result = await Kit.GetWatchlistAvailabilityHandler(tmdbApiKey: null).HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Empty(result.Items);
        Kit.Tmdb.Verify(t => t.GetEnrichmentsAsync(It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(), It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task AnEmptyList_SkipsTmdb()
    {
        var groupId = await GroupWithTitlesAsync();

        var result = await Kit.GetWatchlistAvailabilityHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        Assert.Empty(result.Items);
        Kit.Tmdb.Verify(t => t.GetEnrichmentsAsync(It.IsAny<IReadOnlyCollection<(int, MovieMediaType)>>(), It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
