using Microsoft.AspNetCore.Mvc;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GetMovieDetails;
using MoviePicker.Api.Application.UseCases.LetterboxdRatings;
using MoviePicker.Api.Application.UseCases.People;
using MoviePicker.Api.Application.UseCases.ProfileBanners;
using MoviePicker.Api.Application.UseCases.SearchMovies;
using MoviePicker.Api.Application.UseCases.StreamingLinks;
using MoviePicker.Api.Application.UseCases.TriggerWarnings;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class MovieCatalogCacheHeadersTests
{
    private const string KeptAnHour = "public, max-age=3600, stale-while-revalidate=86400";
    private const string KeptTwoMinutes = "public, max-age=120, stale-while-revalidate=86400";
    private const string SearchKeptTenMinutes = "public, max-age=600";

    private readonly MoviesSearchController _movies = new MoviesSearchController().WithContext();
    private readonly PeopleController _people = new PeopleController().WithContext();

    private string? MoviesCacheControl => _movies.Response.Headers.CacheControl;

    [Fact]
    public async Task Details_TheSameForEveryone_IsKeptAnHourByTheBrowser()
    {
        var handler = new Mock<IGetMovieDetailsHandler>();
        handler.Setup(h => h.HandleAsync(42, MovieMediaType.Movie, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieDetailsResponse { TmdbId = 42 });

        await _movies.GetDetails(42, MovieMediaType.Movie, CatalogLanguage.French, handler.Object, CancellationToken.None);

        Assert.Equal(KeptAnHour, MoviesCacheControl);
    }

    [Fact]
    public async Task Details_UnknownTitle_IsNotKept()
    {
        var result = await _movies.GetDetails(
            99, MovieMediaType.Movie, CatalogLanguage.French, new Mock<IGetMovieDetailsHandler>().Object, CancellationToken.None);

        Assert.IsType<NotFoundResult>(result);
        Assert.True(string.IsNullOrEmpty(MoviesCacheControl));
    }

    [Fact]
    public async Task Backdrops_AreKeptAnHour()
    {
        var handler = new Mock<IGetMovieBackdropsHandler>();
        handler.Setup(h => h.HandleAsync(42, It.IsAny<CancellationToken>())).ReturnsAsync(new MovieBackdropsResponse());

        await _movies.GetBackdrops(42, handler.Object, CancellationToken.None);

        Assert.Equal(KeptAnHour, MoviesCacheControl);
    }

    [Fact]
    public async Task OutsideLookups_MayStillBeFilledIn_SoAreOnlyKeptTwoMinutesBeforeTheBrowserAsksAgain()
    {
        var warnings = new Mock<IGetTriggerWarningsHandler>();
        warnings.Setup(h => h.HandleAsync(42, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(new TriggerWarningsResponse());
        var links = new Mock<IGetStreamingLinksHandler>();
        links.Setup(h => h.HandleAsync(42, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(new StreamingLinksResponse());
        var rating = new Mock<IGetLetterboxdRatingHandler>();
        rating.Setup(h => h.HandleAsync(42, It.IsAny<CancellationToken>())).ReturnsAsync(new LetterboxdRatingResponse());

        await _movies.GetTriggerWarnings(42, MovieMediaType.Movie, warnings.Object, CancellationToken.None);
        var afterWarnings = MoviesCacheControl;
        _movies.Response.Headers.CacheControl = default;
        await _movies.GetStreamingLinks(42, MovieMediaType.Movie, links.Object, CancellationToken.None);
        var afterLinks = MoviesCacheControl;
        _movies.Response.Headers.CacheControl = default;
        await _movies.GetLetterboxdRating(42, rating.Object, CancellationToken.None);

        Assert.Equal(KeptTwoMinutes, afterWarnings);
        Assert.Equal(KeptTwoMinutes, afterLinks);
        Assert.Equal(KeptTwoMinutes, MoviesCacheControl);
    }

    [Fact]
    public async Task Search_IsKeptTenMinutes()
    {
        var handler = new Mock<ISearchMoviesHandler>();
        handler.Setup(h => h.HandleAsync(
                It.IsAny<string>(), It.IsAny<string?>(), It.IsAny<CatalogLanguage>(), It.IsAny<MovieSearchFilters?>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new MovieSearchListResponse());

        await _movies.Search("dune", null, null, null, null, null, null, null, null, CatalogLanguage.French, handler.Object, CancellationToken.None);

        Assert.Equal(SearchKeptTenMinutes, MoviesCacheControl);
    }

    [Fact]
    public async Task Filmography_IsKeptAnHour_UnlessThePersonIsUnknown()
    {
        var handler = new Mock<IGetPersonCreditsHandler>();
        handler.Setup(h => h.HandleAsync(525, CatalogLanguage.French, It.IsAny<CancellationToken>())).ReturnsAsync(new PersonCreditsResponse());

        await _people.GetFilmography(525, CatalogLanguage.French, handler.Object, CancellationToken.None);
        var known = _people.Response.Headers.CacheControl.ToString();
        _people.Response.Headers.CacheControl = default;
        await _people.GetFilmography(1, CatalogLanguage.French, handler.Object, CancellationToken.None);

        Assert.Equal(KeptAnHour, known);
        Assert.True(string.IsNullOrEmpty(_people.Response.Headers.CacheControl));
    }
}
