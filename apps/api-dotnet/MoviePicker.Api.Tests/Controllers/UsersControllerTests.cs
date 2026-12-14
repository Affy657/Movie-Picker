using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Follow;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.SearchUsers;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Application.UseCases.UserStats;
using MoviePicker.Api.Controllers;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class UsersControllerTests
{
    private static UsersController Controller(string? userId) =>
        new UsersController().WithContext(
            userId is null ? null : ControllerTestHelpers.AuthenticatedUser(userId));

    private static ICurrentUserAccessor Viewer(string? userId) =>
        Mock.Of<ICurrentUserAccessor>(accessor => accessor.GetUserId() == userId);

    [Fact]
    public async Task Search_ForwardsQueryAndCurrentUser()
    {
        var handler = new Mock<ISearchUsersHandler>();

        var result = await Controller("u1").Search("mor", "u1", handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("mor", "u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Search_NullQuery_IsForwardedAsIs()
    {
        var handler = new Mock<ISearchUsersHandler>();

        await Controller("u1").Search(null, "u1", handler.Object, CancellationToken.None);

        handler.Verify(h => h.HandleAsync(null, "u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetPublicProfile_ForwardsHandle()
    {
        var handler = new Mock<IGetPublicProfileHandler>();

        var result = await Controller("u1").GetPublicProfile("cinephile", handler.Object, Viewer("u1"), CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("cinephile", "u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetUserStats_ForwardsHandle()
    {
        var handler = new Mock<IGetUserStatsHandler>();

        var result = await Controller(null).GetUserStats("cinephile", handler.Object, Viewer(null), CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("cinephile", null, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetUserStats_ForwardsTheViewer()
    {
        var handler = new Mock<IGetUserStatsHandler>();

        await Controller("u1").GetUserStats("cinephile", handler.Object, Viewer("u1"), CancellationToken.None);

        handler.Verify(h => h.HandleAsync("cinephile", "u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("u1")]
    public async Task GetUserWatchedMovies_ForwardsHandleViewerSkipAndTake(string? viewerId)
    {
        var handler = new Mock<IGetUserWatchedMoviesHandler>();
        var response = new UserWatchedMoviesResponse { Items = [] };
        handler
            .Setup(h => h.HandleAsync("cinephile", viewerId, 1_000, 12, It.IsAny<CancellationToken>()))
            .ReturnsAsync(response);

        var result = await Controller(viewerId).GetUserWatchedMovies("cinephile", 1_000, 12, handler.Object, Viewer(viewerId), CancellationToken.None);

        Assert.Same(response, Assert.IsType<OkObjectResult>(result).Value);
    }

    [Theory]
    [InlineData(null, true)]
    [InlineData("u1", true)]
    [InlineData("u1", false)]
    public async Task GetUserProposedMovies_ForwardsHandleViewerAndFilter(string? viewerId, bool winningOnly)
    {
        var handler = new Mock<IGetUserProposedMoviesHandler>();
        var response = new UserProposedMoviesResponse { Items = [] };
        handler
            .Setup(h => h.HandleAsync("cinephile", viewerId, winningOnly, It.IsAny<CancellationToken>()))
            .ReturnsAsync(response);

        var result = await Controller(viewerId).GetUserProposedMovies("cinephile", winningOnly, handler.Object, Viewer(viewerId), CancellationToken.None);

        Assert.Same(response, Assert.IsType<OkObjectResult>(result).Value);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task GetMyProposedMovies_ReadsTheProposalsAsTheirProposer(bool winningOnly)
    {
        var handler = new Mock<IGetUserProposedMoviesHandler>();
        var response = new UserProposedMoviesResponse { Items = [] };
        handler
            .Setup(h => h.HandleForOwnerAsync("u1", winningOnly, It.IsAny<CancellationToken>()))
            .ReturnsAsync(response);

        var result = await Controller("u1").GetMyProposedMovies(winningOnly, handler.Object, "u1", CancellationToken.None);

        Assert.Same(response, Assert.IsType<OkObjectResult>(result).Value);
    }

    [Fact]
    public async Task Follow_Authenticated_ReturnsNoContent()
    {
        var handler = new Mock<IFollowUserHandler>();

        var result = await Controller("u1").Follow("cinephile", handler.Object, "u1", CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "cinephile", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Unfollow_Authenticated_ReturnsNoContent()
    {
        var handler = new Mock<IUnfollowUserHandler>();

        var result = await Controller("u1").Unfollow("cinephile", handler.Object, "u1", CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "cinephile", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetFollowing_ForwardsHandleAndViewer()
    {
        var handler = new Mock<IGetFollowingListHandler>();

        var result = await Controller("u1").GetFollowing("cinephile", handler.Object, Viewer("u1"), CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("cinephile", "u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetFollowers_ForwardsHandleAndViewer()
    {
        var handler = new Mock<IGetFollowersListHandler>();

        var result = await Controller("u1").GetFollowers("cinephile", handler.Object, Viewer("u1"), CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("cinephile", "u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetMyWatchedMovies_ForwardsTheCurrentUserSkipAndTake()
    {
        var handler = new Mock<IGetUserWatchedMoviesHandler>();
        handler
            .Setup(h => h.HandleForUserAsync("u1", 1_000, 1, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UserWatchedMoviesResponse { Items = [] });

        var result = await Controller("u1")
            .GetMyWatchedMovies(1_000, 1, handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleForUserAsync("u1", 1_000, 1, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task GetMyWatchedMovies_NeverGoesThroughThePublicProfile()
    {
        var handler = new Mock<IGetUserWatchedMoviesHandler>();
        handler
            .Setup(h => h.HandleForUserAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UserWatchedMoviesResponse { Items = [] });

        await Controller("u1")
            .GetMyWatchedMovies(0, 6, handler.Object, "u1", CancellationToken.None);

        handler.Verify(
            h => h.HandleAsync(It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<int>(), It.IsAny<int>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Fact]
    public async Task GetFollowingWatchedMovies_ForwardsTheCurrentUser()
    {
        var handler = new Mock<IGetFollowedWatchedMoviesHandler>();
        handler
            .Setup(h => h.HandleAsync("u1", 20, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UserWatchedMoviesResponse { Items = [] });

        var result = await Controller("u1")
            .GetFollowingWatchedMovies(20, handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("u1", 20, It.IsAny<CancellationToken>()), Times.Once);
    }

}
