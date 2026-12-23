using System.Net;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Moq.Protected;
using MoviePicker.Api.Infrastructure.Letterboxd;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class LetterboxdWatchlistClientTests
{
    private const string RealPosterMarkup =
        "<li class=\"griditem\">\n\t<div class=\"react-component\" data-component-class=\"LazyPoster\" "
        + "data-request-poster-metadata=\"true\" data-likeable=\"true\" data-watchable=\"true\" "
        + "data-rateable=\"true\" data-image-width=\"125\" data-image-height=\"187\" "
        + "data-item-name=\"The Polar Express (2004)\" data-item-slug=\"the-polar-express\" "
        + "data-item-link=\"/film/the-polar-express/\" "
        + "data-item-full-display-name=\"The Polar Express (2004)\" "
        + "data-postered-identifier=\"{&quot;lid&quot;:&quot;23am&quot;,&quot;uid&quot;:&quot;film:48883&quot;}\" "
        + "data-poster-url=\"/film/the-polar-express/image-150/\" data-is-linked=\"true\" "
        + "data-target-link=\"/film/the-polar-express/\"></div>\n</li>";

    private static string Poster(string slug, string displayName) =>
        $"<div class=\"react-component\" data-component-class=\"LazyPoster\" "
        + $"data-item-name=\"{displayName}\" data-item-slug=\"{slug}\" "
        + $"data-item-link=\"/film/{slug}/\" data-item-full-display-name=\"{displayName}\"></div>";

    private static string Page(int totalEntries, params string[] posters) =>
        "<html><body><div class=\"cols-2 js-watchlist-content\" "
        + $"data-num-entries=\"{totalEntries}\"><ul class=\"grid\">{string.Join("\n", posters)}</ul></div></body></html>";

    private static (LetterboxdWatchlistClient Sut, Mock<HttpMessageHandler> Handler) CreateSut(
        Func<Uri, HttpResponseMessage> respond)
    {
        var handler = new Mock<HttpMessageHandler>();
        handler.Protected()
            .Setup<Task<HttpResponseMessage>>(
                "SendAsync",
                ItExpr.IsAny<HttpRequestMessage>(),
                ItExpr.IsAny<CancellationToken>())
            .Returns((HttpRequestMessage req, CancellationToken _) => Task.FromResult(respond(req.RequestUri!)));

        var sut = new LetterboxdWatchlistClient(
            new HttpClient(handler.Object),
            NullLogger<LetterboxdWatchlistClient>.Instance);
        return (sut, handler);
    }

    private static (LetterboxdWatchlistClient Sut, Mock<HttpMessageHandler> Handler) CreateSut(
        string body,
        HttpStatusCode status = HttpStatusCode.OK) =>
        CreateSut(_ => new HttpResponseMessage(status) { Content = new StringContent(body) });

    [Fact]
    public async Task GetWatchlistAsync_ParsesSlugTitleAndYearFromRealMarkup()
    {
        var (sut, _) = CreateSut(Page(1, RealPosterMarkup));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.True(snapshot.IsComplete);
        var film = Assert.Single(snapshot.Films);
        Assert.Equal("the-polar-express", film.Slug);
        Assert.Equal("The Polar Express", film.Title);
        Assert.Equal("2004", film.Year);
    }

    [Fact]
    public async Task GetWatchlistAsync_DecodesHtmlEntitiesInTitle()
    {
        var (sut, _) = CreateSut(Page(1, Poster("milk-serial", "Milk &amp; Serial (2024)")));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.Equal("Milk & Serial", Assert.Single(snapshot.Films).Title);
    }

    [Fact]
    public async Task GetWatchlistAsync_OngoingSeriesWithOpenYearRange_ParsesStartYear()
    {
        var (sut, _) = CreateSut(Page(1, Poster("midnight-mass", "Midnight Mass (2021–)")));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        var film = Assert.Single(snapshot.Films);
        Assert.Equal("Midnight Mass", film.Title);
        Assert.Equal("2021", film.Year);
    }

    [Fact]
    public async Task GetWatchlistAsync_SeriesWithClosedYearRange_ParsesStartYear()
    {
        var (sut, _) = CreateSut(Page(1, Poster("some-show", "Some Show (2019-2021)")));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        var film = Assert.Single(snapshot.Films);
        Assert.Equal("Some Show", film.Title);
        Assert.Equal("2019", film.Year);
    }

    [Fact]
    public async Task GetWatchlistAsync_NoParsableYear_FallsBackToEmptyYear()
    {
        var (sut, _) = CreateSut(Page(1, Poster("mystery-title", "A Title Without A Year")));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        var film = Assert.Single(snapshot.Films);
        Assert.Equal("A Title Without A Year", film.Title);
        Assert.Equal(string.Empty, film.Year);
    }

    [Fact]
    public async Task GetWatchlistAsync_FollowsPaginationUntilAnnouncedTotal()
    {
        var (sut, handler) = CreateSut(uri => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(uri.AbsolutePath.Contains("/page/2/")
                ? Page(3, Poster("akira", "Akira (1988)"))
                : Page(3, Poster("inception", "Inception (2010)"), Poster("dune", "Dune (2021)")))
        });

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.True(snapshot.IsComplete);
        Assert.Equal(3, snapshot.Films.Count);
        Assert.Equal(["inception", "dune", "akira"], snapshot.Films.Select(f => f.Slug));
        handler.Protected().Verify(
            "SendAsync",
            Times.Exactly(2),
            ItExpr.IsAny<HttpRequestMessage>(),
            ItExpr.IsAny<CancellationToken>());
    }

    [Fact]
    public async Task GetWatchlistAsync_EmptyWatchlist_IsCompleteWithNoFilm()
    {
        var (sut, _) = CreateSut(Page(0));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.True(snapshot.IsComplete);
        Assert.Empty(snapshot.Films);
    }

    [Fact]
    public async Task GetWatchlistAsync_FewerFilmsThanAnnounced_IsIncomplete()
    {
        var (sut, _) = CreateSut(uri => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(uri.AbsolutePath.Contains("/page/")
                ? Page(5)
                : Page(5, Poster("inception", "Inception (2010)")))
        });

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsComplete);
        Assert.Empty(snapshot.Films);
    }

    private static int PageNumber(Uri uri)
    {
        var segments = uri.AbsolutePath.Split('/', StringSplitOptions.RemoveEmptyEntries);
        var pageIndex = Array.IndexOf(segments, "page");
        return pageIndex >= 0 ? int.Parse(segments[pageIndex + 1], System.Globalization.CultureInfo.InvariantCulture) : 1;
    }

    [Fact]
    public async Task GetWatchlistAsync_NextPageUnreachable_KeepsTheFirstPageAsAPartialRead()
    {
        var (sut, _) = CreateSut(uri => PageNumber(uri) == 1
            ? new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(Page(3, Poster("dune", "Dune (2021)"), Poster("akira", "Akira (1988)")))
            }
            : new HttpResponseMessage(HttpStatusCode.Forbidden) { Content = new StringContent("Just a moment...") });

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.True(snapshot.IsComplete);
        Assert.True(snapshot.IsTruncated);
        Assert.False(snapshot.ConfirmsDepartures);
        Assert.Equal(["dune", "akira"], snapshot.Films.Select(f => f.Slug));
    }

    [Fact]
    public async Task GetWatchlistAsync_WatchlistLongerThanThePageBudget_KeepsWhatWasRead()
    {
        const int announced = 5_000;
        var (sut, handler) = CreateSut(uri =>
        {
            var page = PageNumber(uri);
            return new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(Page(
                    announced,
                    Poster($"film-{page}-a", $"Film {page} A (2001)"),
                    Poster($"film-{page}-b", $"Film {page} B (2002)")))
            };
        });

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.True(snapshot.IsComplete);
        Assert.InRange(snapshot.Films.Count, 2, announced - 1);
        Assert.Equal(["film-1-a", "film-1-b"], snapshot.Films.Take(2).Select(f => f.Slug));
        Assert.Equal(announced, snapshot.Total);
        Assert.True(snapshot.IsTruncated);
        handler.Protected().Verify(
            "SendAsync",
            Times.Exactly(snapshot.Films.Count / 2),
            ItExpr.IsAny<HttpRequestMessage>(),
            ItExpr.IsAny<CancellationToken>());
    }

    [Fact]
    public async Task GetWatchlistAsync_PagesRepeatingTheFirstOne_IsIncomplete()
    {
        var (sut, _) = CreateSut(Page(500, Poster("inception", "Inception (2010)"), Poster("dune", "Dune (2021)")));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsComplete);
        Assert.False(snapshot.IsTruncated);
    }

    [Fact]
    public async Task GetWatchlistAsync_FullRead_IsNotTruncated()
    {
        var (sut, _) = CreateSut(Page(1, RealPosterMarkup));

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsTruncated);
        Assert.Equal(1, snapshot.Total);
    }

    [Fact]
    public async Task GetWatchlistAsync_MissingEntryCounter_IsIncomplete()
    {
        var (sut, _) = CreateSut("<html><body><p>Sorry, we can’t find that page.</p></body></html>");

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsComplete);
    }

    [Fact]
    public async Task GetWatchlistAsync_HttpError_IsIncomplete()
    {
        var (sut, _) = CreateSut("nope", HttpStatusCode.InternalServerError);

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsComplete);
        Assert.True(snapshot.MayAnswerLater);
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound, false)]
    [InlineData(HttpStatusCode.Forbidden, false)]
    [InlineData(HttpStatusCode.TooManyRequests, true)]
    public async Task GetWatchlistAsync_Refused_SaysWhetherALaterReadCanSucceed(HttpStatusCode status, bool mayAnswerLater)
    {
        var (sut, _) = CreateSut("nope", status);

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsComplete);
        Assert.Equal(mayAnswerLater, snapshot.MayAnswerLater);
    }

    [Fact]
    public async Task GetWatchlistAsync_MoreThanFourThousandFilms_AreAllRead()
    {
        const int announced = 28 * 145;
        var (sut, _) = CreateSut(uri => new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = new StringContent(Page(
                announced,
                [.. Enumerable.Range(1, 28).Select(film => Poster($"film-{PageNumber(uri)}-{film}", $"Film {film} (2001)"))]))
        });

        var snapshot = await sut.GetWatchlistAsync("affy657");

        Assert.False(snapshot.IsTruncated);
        Assert.Equal(announced, snapshot.Films.Count);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    [InlineData("bad/user")]
    [InlineData("pseudo avec espace")]
    public async Task GetWatchlistAsync_InvalidUsername_IsIncompleteWithoutHttpCall(string username)
    {
        var (sut, handler) = CreateSut(Page(1, Poster("inception", "Inception (2010)")));

        var snapshot = await sut.GetWatchlistAsync(username);

        Assert.False(snapshot.IsComplete);
        handler.Protected().Verify(
            "SendAsync",
            Times.Never(),
            ItExpr.IsAny<HttpRequestMessage>(),
            ItExpr.IsAny<CancellationToken>());
    }
}
