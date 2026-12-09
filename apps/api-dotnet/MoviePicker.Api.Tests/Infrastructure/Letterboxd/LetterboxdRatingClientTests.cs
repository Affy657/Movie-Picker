using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class LetterboxdRatingClientTests
{
    private const int TmdbId = 27205;
    private const string LookupPath = "/tmdb/27205/";
    private const string FilmPath = "/film/inception/";
    private const string FilmUrl = "https://letterboxd.com/film/inception/";

    private const string CdataOpen = "/* <![CDATA[ */";
    private const string CdataClose = "/* ]]> */";

    private const string RatedFilmPage = $$$"""
        <html><head>
        <script type="application/ld+json">
        {{{CdataOpen}}}
        {"@type":"Movie","url":"https://letterboxd.com/film/inception/","name":"Inception","aggregateRating":{"bestRating":5,"reviewCount":466057,"@type":"AggregateRating","ratingValue":4.24,"ratingCount":4678887,"worstRating":0.5}}
        {{{CdataClose}}}
        </script>
        </head><body data-tmdb-type="movie" data-tmdb-id="27205"></body></html>
        """;

    private const string UnratedFilmPage = $$$"""
        <html><head>
        <script type="application/ld+json">
        {{{CdataOpen}}}
        {"@type":"Movie","url":"https://letterboxd.com/film/inception/","name":"Inception"}
        {{{CdataClose}}}
        </script>
        </head><body></body></html>
        """;

    private readonly List<HttpRequestMessage> _requests = [];
    private readonly RecordingSharedQuota _quota = new();

    private LetterboxdRatingClient Build(Func<HttpRequestMessage, HttpResponseMessage> answer)
    {
        var handler = new RecordingHandler(request =>
        {
            _requests.Add(request);
            return answer(request);
        });
        var http = new HttpClient(handler);
        LetterboxdRatingClient.ConfigureHttpClient(http);
        return new LetterboxdRatingClient(http, _quota, NullLogger<LetterboxdRatingClient>.Instance);
    }

    private static HttpResponseMessage Html(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "text/html") };

    private static HttpResponseMessage RedirectTo(string location)
    {
        var response = new HttpResponseMessage(HttpStatusCode.Found);
        response.Headers.Location = new Uri(location, UriKind.RelativeOrAbsolute);
        return response;
    }

    private static Func<HttpRequestMessage, HttpResponseMessage> LetterboxdServing(string filmPage, string location = FilmPath) =>
        request => request.RequestUri!.AbsolutePath == LookupPath ? RedirectTo(location) : Html(filmPage);

    [Fact]
    public async Task FindAsync_RatedFilm_GivesTheAverageTheCountAndThePage()
    {
        var lookup = await Build(LetterboxdServing(RatedFilmPage)).FindAsync(TmdbId);

        Assert.True(lookup.IsAnswered);
        Assert.Equal(new LetterboxdRating(4.24, 4_678_887, FilmUrl), lookup.Rating);
    }

    [Fact]
    public async Task FindAsync_FollowsTheTmdbLookupToTheFilmPage()
    {
        await Build(LetterboxdServing(RatedFilmPage)).FindAsync(TmdbId);

        Assert.Equal(
            ["https://letterboxd.com/tmdb/27205/", FilmUrl],
            _requests.Select(request => request.RequestUri!.AbsoluteUri));
    }

    [Fact]
    public async Task FindAsync_AbsoluteRedirect_IsFollowedToo()
    {
        var lookup = await Build(LetterboxdServing(RatedFilmPage, FilmUrl)).FindAsync(TmdbId);

        Assert.Equal(FilmUrl, lookup.Rating?.Url);
    }

    [Theory]
    [InlineData("https://example.com/film/inception/")]
    [InlineData("/films/popular/")]
    [InlineData("/search/inception/")]
    public async Task FindAsync_RedirectOutsideAFilmPage_IsNotFollowed(string location)
    {
        var lookup = await Build(LetterboxdServing(RatedFilmPage, location)).FindAsync(TmdbId);

        Assert.True(lookup.IsAnswered);
        Assert.Null(lookup.Rating);
        Assert.Single(_requests);
    }

    [Fact]
    public async Task FindAsync_FilmUnknownToLetterboxd_IsAnsweredWithoutRating()
    {
        var lookup = await Build(_ => Html("<html>Sorry, we can’t find the page</html>")).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
        Assert.Single(_requests);
    }

    [Fact]
    public async Task FindAsync_LookupNotFound_IsAnsweredWithoutRating()
    {
        var lookup = await Build(_ => Html("", HttpStatusCode.NotFound)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
    }

    [Fact]
    public async Task FindAsync_FilmTooRarelyRatedForAnAverage_IsAnsweredWithoutRating()
    {
        var lookup = await Build(LetterboxdServing(UnratedFilmPage)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
    }

    [Theory]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    [InlineData(HttpStatusCode.ServiceUnavailable)]
    public async Task FindAsync_LookupRefused_IsUnavailable(HttpStatusCode status)
    {
        var lookup = await Build(_ => Html("blocked", status)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
    }

    [Fact]
    public async Task FindAsync_FilmPageRefused_IsUnavailable()
    {
        var lookup = await Build(request => request.RequestUri!.AbsolutePath == LookupPath
            ? RedirectTo(FilmPath)
            : Html("blocked", HttpStatusCode.Forbidden)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
    }

    [Theory]
    [InlineData("<html>no structured data</html>")]
    [InlineData("""<script type="application/ld+json">{ not json</script>""")]
    public async Task FindAsync_FilmPageWithoutReadableStructuredData_IsUnavailable(string filmPage)
    {
        var lookup = await Build(LetterboxdServing(filmPage)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
    }

    [Theory]
    [InlineData("""<script type="application/ld+json">{"aggregateRating":{"ratingValue":"high","ratingCount":3}}</script>""")]
    [InlineData("""<script type="application/ld+json">{"aggregateRating":{"ratingValue":7.5,"ratingCount":3}}</script>""")]
    [InlineData("""<script type="application/ld+json">{"aggregateRating":{"ratingValue":4.1,"ratingCount":0}}</script>""")]
    public async Task FindAsync_FilmPageWithoutAReadableRating_IsAnsweredWithoutRating(string filmPage)
    {
        var lookup = await Build(LetterboxdServing(filmPage)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
    }

    public static TheoryData<string> Failures => ["network", "decompression", "regex"];

    [Theory]
    [MemberData(nameof(Failures))]
    public async Task FindAsync_Failure_IsUnavailable(string failure)
    {
        Exception error = failure switch
        {
            "network" => new HttpRequestException("down"),
            "decompression" => new InvalidDataException("bad gzip"),
            _ => new RegexMatchTimeoutException("slow"),
        };

        var lookup = await Build(_ => throw error).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
    }

    [Fact]
    public async Task FindAsync_EachLookup_TakesOnceFromTheSharedQuotaPerMinuteAndPerDay()
    {
        await Build(LetterboxdServing(RatedFilmPage)).FindAsync(TmdbId);

        Assert.Equal(
            [
                new SharedQuotaCall("letterboxd-rating-minute", "outbound", 30, TimeSpan.FromMinutes(1)),
                new SharedQuotaCall("letterboxd-rating-day", "outbound", 600, TimeSpan.FromDays(1)),
            ],
            _quota.Calls);
    }

    [Fact]
    public async Task FindAsync_QuotaSpent_IsUnavailableWithoutCallingLetterboxd()
    {
        _quota.Allows = false;

        var lookup = await Build(LetterboxdServing(RatedFilmPage)).FindAsync(TmdbId);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
        Assert.Empty(_requests);
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(answer(request));
    }
}
