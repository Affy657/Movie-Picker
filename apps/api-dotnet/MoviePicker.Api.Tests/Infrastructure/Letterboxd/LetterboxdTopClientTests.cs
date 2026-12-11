using System.Globalization;
using System.Net;
using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class LetterboxdTopClientTests
{
    private const string ListPath = "/official/list/letterboxds-top-500-films/";
    private const string UpdatedAt = "2026-12-07T15:44:19.959Z";

    private readonly List<HttpRequestMessage> _requests = [];
    private readonly RecordingSharedQuota _quota = new();

    private LetterboxdTopClient Build(Func<HttpRequestMessage, HttpResponseMessage> answer)
    {
        var http = new HttpClient(new RecordingHandler(request =>
        {
            _requests.Add(request);
            return answer(request);
        }));
        LetterboxdTopClient.ConfigureHttpClient(http);
        return new LetterboxdTopClient(http, _quota, NullLogger<LetterboxdTopClient>.Instance);
    }

    private static HttpResponseMessage Html(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "text/html") };

    private static HttpResponseMessage Moved(string location)
    {
        var response = new HttpResponseMessage(HttpStatusCode.MovedPermanently);
        response.Headers.Location = new Uri(location, UriKind.RelativeOrAbsolute);
        return response;
    }

    private static string Entry(int rank) =>
        $"""
        <li class="posteritem numbered-list-item" data-owner-rating="0" data-object-id="filmListEntry:{rank}" data-object-name="list" > <div class="react-component" data-component-class="LazyPoster" data-item-name="Film {rank} (1962)" data-item-slug="film-{rank}" data-item-link="/film/film-{rank}/" data-list-index="{rank - 1}" > <div class="poster film-poster"> <img src="empty.png" alt="Film {rank}"/> </div> </div> <p class="list-number">{rank}</p> </li>
        """;

    private static string ListPage(int page, int perPage = LetterboxdTopClient.FilmsPerPage, string? updatedAt = UpdatedAt)
    {
        var first = ((page - 1) * LetterboxdTopClient.FilmsPerPage) + 1;
        var entries = string.Concat(Enumerable.Range(first, perPage).Select(Entry));
        var updated = updatedAt is null
            ? string.Empty
            : $"""<span class="updated">Updated <time datetime="{updatedAt}" class="timeago">{updatedAt}</time></span>""";
        return $"""
            <html><body>
            <span class="published">Published <time datetime="2013-11-08T10:38:22.466Z">2013</time></span>{updated}
            <ul class="poster-list -p125 -grid">{entries}</ul>
            </body></html>
            """;
    }

    private static int PageOf(HttpRequestMessage request)
    {
        var path = request.RequestUri!.AbsolutePath;
        if (path == ListPath)
            return 1;
        var segments = path.TrimEnd('/').Split('/');
        return int.Parse(segments[^1], CultureInfo.InvariantCulture);
    }

    private static Func<HttpRequestMessage, HttpResponseMessage> Serving(Func<int, string> pageBody) =>
        request => Html(pageBody(PageOf(request)));

    [Fact]
    public async Task ReadListingAsync_ReadsTheFivePagesInRankOrder()
    {
        var listing = await Build(Serving(page => ListPage(page))).ReadListingAsync();

        Assert.NotNull(listing);
        Assert.Equal(LetterboxdTopClient.ListSize, listing.Films.Count);
        Assert.Equal(new LetterboxdListedFilm(1, "film-1"), listing.Films[0]);
        Assert.Equal(new LetterboxdListedFilm(500, "film-500"), listing.Films[^1]);
        Assert.Equal(DateTimeOffset.Parse(UpdatedAt, CultureInfo.InvariantCulture), listing.UpdatedAt);
        Assert.Equal(
            [
                "https://letterboxd.com/official/list/letterboxds-top-500-films/",
                "https://letterboxd.com/official/list/letterboxds-top-500-films/page/2/",
                "https://letterboxd.com/official/list/letterboxds-top-500-films/page/3/",
                "https://letterboxd.com/official/list/letterboxds-top-500-films/page/4/",
                "https://letterboxd.com/official/list/letterboxds-top-500-films/page/5/"
            ],
            _requests.Select(request => request.RequestUri!.AbsoluteUri).Order(StringComparer.Ordinal));
    }

    [Fact]
    public async Task ReadListingAsync_PosterOutsideTheList_IsNotTakenForTheFirstFilm()
    {
        const string sidebar = """<aside><div data-item-slug="a-sidebar-film"></div></aside>""";
        var client = Build(Serving(page => page == 1 ? ListPage(page).Replace("<ul", sidebar + "<ul", StringComparison.Ordinal) : ListPage(page)));

        var listing = await client.ReadListingAsync();

        Assert.NotNull(listing);
        Assert.Equal(new LetterboxdListedFilm(1, "film-1"), listing.Films[0]);
        Assert.DoesNotContain(listing.Films, film => film.Slug == "a-sidebar-film");
    }

    [Fact]
    public async Task ReadListingAsync_WithoutAnUpdateDate_StillGivesTheFilms()
    {
        var listing = await Build(Serving(page => ListPage(page, updatedAt: null))).ReadListingAsync();

        Assert.NotNull(listing);
        Assert.Null(listing.UpdatedAt);
        Assert.Equal(LetterboxdTopClient.ListSize, listing.Films.Count);
    }

    [Fact]
    public async Task ReadListingAsync_APageRefused_GivesNothing()
    {
        var client = Build(request => PageOf(request) == 3
            ? Html("Just a moment...", HttpStatusCode.Forbidden)
            : Html(ListPage(PageOf(request))));

        Assert.Null(await client.ReadListingAsync());
    }

    [Fact]
    public async Task ReadListingAsync_AShortPage_GivesNothing()
    {
        var client = Build(request => Html(ListPage(PageOf(request), perPage: PageOf(request) == 5 ? 99 : 100)));

        Assert.Null(await client.ReadListingAsync());
    }

    [Fact]
    public async Task ReadListingAsync_TheSamePageServedTwice_GivesNothing()
    {
        var client = Build(Serving(_ => ListPage(1)));

        Assert.Null(await client.ReadListingAsync());
    }

    [Fact]
    public async Task ReadListingAsync_TimedOut_GivesNothing()
    {
        var client = Build(_ => throw new TaskCanceledException("timed out"));

        Assert.Null(await client.ReadListingAsync());
    }

    [Fact]
    public async Task FindFilmAsync_MoviePage_GivesItsTmdbId()
    {
        var client = Build(_ => Html("""<body class="film" data-tmdb-type="movie" data-tmdb-id="14537"></body>"""));

        var lookup = await client.FindFilmAsync("harakiri");

        Assert.Equal(LetterboxdFilmLookup.Movie(14537), lookup);
        Assert.Equal("https://letterboxd.com/film/harakiri/", Assert.Single(_requests).RequestUri!.AbsoluteUri);
    }

    [Theory]
    [InlineData("""<body data-tmdb-type="tv" data-tmdb-id="1396"></body>""")]
    [InlineData("""<body class="film"></body>""")]
    public async Task FindFilmAsync_PageWithoutAMovieId_IsNotAMovie(string page)
    {
        var lookup = await Build(_ => Html(page)).FindFilmAsync("a-series");

        Assert.Equal(LetterboxdFilmLookup.NotAMovie, lookup);
    }

    [Fact]
    public async Task FindFilmAsync_MissingPage_IsNotAMovie()
    {
        var lookup = await Build(_ => Html("not found", HttpStatusCode.NotFound)).FindFilmAsync("gone");

        Assert.Equal(LetterboxdFilmLookup.NotAMovie, lookup);
    }

    [Fact]
    public async Task FindFilmAsync_PageMovedOnLetterboxd_FollowsItOnce()
    {
        var client = Build(request => request.RequestUri!.AbsolutePath == "/film/old-slug/"
            ? Moved("/film/new-slug/")
            : Html("""<body class="film" data-tmdb-type="movie" data-tmdb-id="14537"></body>"""));

        var lookup = await client.FindFilmAsync("old-slug");

        Assert.Equal(LetterboxdFilmLookup.Movie(14537), lookup);
        Assert.Equal(
            ["https://letterboxd.com/film/old-slug/", "https://letterboxd.com/film/new-slug/"],
            _requests.Select(request => request.RequestUri!.AbsoluteUri));
    }

    [Theory]
    [InlineData("https://example.com/film/new-slug/")]
    [InlineData("/film/new-slug/?x=1")]
    [InlineData("/films/popular/")]
    public async Task FindFilmAsync_MovedOutsideAFilmPage_IsRetriedLaterWithoutFollowing(string location)
    {
        var lookup = await Build(_ => Moved(location)).FindFilmAsync("old-slug");

        Assert.Equal(LetterboxdFilmLookup.Unavailable, lookup);
        Assert.Single(_requests);
    }

    [Fact]
    public async Task FindFilmAsync_Refused_IsUnavailable()
    {
        var lookup = await Build(_ => Html("Just a moment...", HttpStatusCode.Forbidden)).FindFilmAsync("harakiri");

        Assert.Equal(LetterboxdFilmLookup.Unavailable, lookup);
    }

    [Fact]
    public async Task FindFilmAsync_SlugOutsideTheFilmPathShape_IsNotAMovieWithoutAnyRequest()
    {
        var lookup = await Build(_ => Html(string.Empty)).FindFilmAsync("../admin");

        Assert.Equal(LetterboxdFilmLookup.NotAMovie, lookup);
        Assert.Empty(_requests);
    }

    [Fact]
    public async Task FindFilmAsync_QuotaSpent_IsUnavailableWithoutAnyRequest()
    {
        _quota.Allows = false;

        var lookup = await Build(_ => Html(string.Empty)).FindFilmAsync("harakiri");

        Assert.Equal(LetterboxdFilmLookup.Unavailable, lookup);
        Assert.Empty(_requests);
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(answer(request));
    }
}
