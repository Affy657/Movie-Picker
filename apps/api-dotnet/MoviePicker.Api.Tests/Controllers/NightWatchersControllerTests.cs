using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Watchers;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class NightWatchersControllerTests
{
    private readonly Mock<IGetNightWatchersHandler> _handler = new();
    private readonly NightWatchersController _sut = new NightWatchersController().WithContext();

    [Fact]
    public async Task Get_ReadsEachTitleKey_AndIgnoresTheMalformedOnes()
    {
        var response = new NightWatchersResponse();
        IReadOnlyCollection<MovieListTitle>? asked = null;
        _handler
            .Setup(h => h.HandleAsync("abc", It.IsAny<IReadOnlyCollection<MovieListTitle>>(), It.IsAny<CancellationToken>()))
            .Callback<string, IReadOnlyCollection<MovieListTitle>, CancellationToken>((_, titles, _) => asked = titles)
            .ReturnsAsync(response);

        var result = await _sut.Get(
            "abc",
            ["movie-603", "tv-1399", "book-12", "movie-x", "603", "movie--4", ""],
            _handler.Object,
            CancellationToken.None);

        var ok = Assert.IsType<OkObjectResult>(result);
        Assert.Same(response, ok.Value);
        Assert.Equal([new MovieListTitle(603, MovieMediaType.Movie), new MovieListTitle(1399, MovieMediaType.Tv)], asked);
    }

    [Fact]
    public async Task Get_WithoutTitles_AsksForNone()
    {
        _handler
            .Setup(h => h.HandleAsync("abc", It.Is<IReadOnlyCollection<MovieListTitle>>(titles => titles.Count == 0), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new NightWatchersResponse());

        var result = await _sut.Get("abc", null, _handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public void Get_IsOpenLikeTheNightItselfAndRateLimitedLikeTheWatchedFilms()
    {
        var method = typeof(NightWatchersController).GetMethod(nameof(NightWatchersController.Get))!;

        Assert.Empty(typeof(NightWatchersController).GetCustomAttributes(typeof(AuthorizeAttribute), inherit: true));
        Assert.Empty(method.GetCustomAttributes(typeof(AuthorizeAttribute), inherit: true));
        var rateLimit = Assert.Single(method.GetCustomAttributes(typeof(EnableRateLimitingAttribute), inherit: true));
        Assert.Equal(RateLimitingExtensions.WatchedReadPolicy, ((EnableRateLimitingAttribute)rateLimit).PolicyName);
    }
}
