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
    private const string FilmPath = "/film/inception/";
    private const string FilmUrl = "https://letterboxd.com/film/inception/";
    private const string DatedFilmUrl = "https://letterboxd.com/film/inception-2010/";
    private const string TmdbLink = """<a href="https://www.themoviedb.org/movie/27205/">TMDB</a>""";

    private static readonly LetterboxdRatedFilm Inception = new(TmdbId, "Inception", "Inception", "2010");

    private const string CdataOpen = "/* <![CDATA[ */";
    private const string CdataClose = "/* ]]> */";

    private const string RatedFilmPage = $$$"""
        <html><head>
        <script type="application/ld+json">
        {{{CdataOpen}}}
        {"@type":"Movie","url":"https://letterboxd.com/film/inception/","name":"Inception","aggregateRating":{"bestRating":5,"reviewCount":466057,"@type":"AggregateRating","ratingValue":4.24,"ratingCount":4678887,"worstRating":0.5}}
        {{{CdataClose}}}
        </script>
        </head><body><a href="https://www.themoviedb.org/movie/27205/">TMDB</a></body></html>
        """;

    private const string UnratedFilmPage = $$$"""
        <html><head>
        <script type="application/ld+json">
        {{{CdataOpen}}}
        {"@type":"Movie","url":"https://letterboxd.com/film/inception/","name":"Inception"}
        {{{CdataClose}}}
        </script>
        </head><body><a href="https://www.themoviedb.org/movie/27205/">TMDB</a></body></html>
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

    private static Func<HttpRequestMessage, HttpResponseMessage> LetterboxdServing(string filmPage, string path = FilmPath) =>
        request => request.RequestUri!.AbsolutePath == path ? Html(filmPage) : Html("", HttpStatusCode.NotFound);

    private IEnumerable<string> AskedAddresses => _requests.Select(request => request.RequestUri!.AbsoluteUri);

    [Fact]
    public async Task FindAsync_RatedFilm_GivesTheAverageTheCountAndThePage()
    {
        var lookup = await Build(LetterboxdServing(RatedFilmPage)).FindAsync(Inception);

        Assert.True(lookup.IsAnswered);
        Assert.Equal(new LetterboxdRating(4.24, 4_678_887, FilmUrl), lookup.Rating);
        Assert.Equal([FilmUrl], AskedAddresses);
    }

    [Fact]
    public async Task FindAsync_AddressTakenByAnotherFilm_TriesTheDatedOne()
    {
        var namesake = RatedFilmPage.Replace("movie/27205", "movie/272051", StringComparison.Ordinal);

        var lookup = await Build(request => Html(request.RequestUri!.AbsolutePath == FilmPath ? namesake : RatedFilmPage))
            .FindAsync(Inception);

        Assert.Equal(DatedFilmUrl, lookup.Rating?.Url);
        Assert.Equal([FilmUrl, DatedFilmUrl], AskedAddresses);
    }

    [Fact]
    public async Task FindAsync_FilmMovedOnLetterboxd_IsFollowedToItsNewAddress()
    {
        var film = new LetterboxdRatedFilm(TmdbId, "Inception!", null, null);

        var lookup = await Build(request => request.RequestUri!.AbsolutePath == FilmPath
            ? RedirectTo("/film/inception-1/")
            : Html(RatedFilmPage)).FindAsync(film);

        Assert.Equal("https://letterboxd.com/film/inception-1/", lookup.Rating?.Url);
    }

    [Theory]
    [InlineData("https://example.com/film/inception/")]
    [InlineData("/films/popular/")]
    [InlineData("/search/inception/")]
    public async Task FindAsync_RedirectOutsideAFilmPage_IsNotFollowed(string location)
    {
        var lookup = await Build(_ => RedirectTo(location)).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
        Assert.Equal([FilmUrl, DatedFilmUrl], AskedAddresses);
    }

    [Fact]
    public async Task FindAsync_FilmUnknownToLetterboxd_IsAnsweredWithoutRating()
    {
        var lookup = await Build(_ => Html("", HttpStatusCode.NotFound)).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
        Assert.Equal([FilmUrl, DatedFilmUrl], AskedAddresses);
    }

    [Fact]
    public async Task FindAsync_FilmTooRarelyRatedForAnAverage_IsAnsweredWithoutRating()
    {
        var lookup = await Build(LetterboxdServing(UnratedFilmPage)).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.NotRated, lookup);
    }

    [Theory]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    [InlineData(HttpStatusCode.ServiceUnavailable)]
    public async Task FindAsync_PageRefused_IsUnavailableAndStopsThere(HttpStatusCode status)
    {
        var lookup = await Build(_ => Html("blocked", status)).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
        Assert.Single(_requests);
    }

    [Theory]
    [InlineData("<html>no structured data</html>")]
    [InlineData("""<script type="application/ld+json">{ not json</script>""")]
    public async Task FindAsync_FilmPageWithoutReadableStructuredData_IsUnavailable(string filmPage)
    {
        var lookup = await Build(LetterboxdServing(filmPage + TmdbLink)).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
    }

    [Theory]
    [InlineData("""<script type="application/ld+json">{"aggregateRating":{"ratingValue":"high","ratingCount":3}}</script>""")]
    [InlineData("""<script type="application/ld+json">{"aggregateRating":{"ratingValue":7.5,"ratingCount":3}}</script>""")]
    [InlineData("""<script type="application/ld+json">{"aggregateRating":{"ratingValue":4.1,"ratingCount":0}}</script>""")]
    public async Task FindAsync_FilmPageWithoutAReadableRating_IsAnsweredWithoutRating(string filmPage)
    {
        var lookup = await Build(LetterboxdServing(filmPage + TmdbLink)).FindAsync(Inception);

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

        var lookup = await Build(_ => throw error).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
    }

    [Fact]
    public async Task FindAsync_EachPage_TakesOnceFromTheSharedQuotaPerMinuteAndPerDay()
    {
        await Build(LetterboxdServing(RatedFilmPage)).FindAsync(Inception);

        Assert.Equal(
            [
                new SharedQuotaCall("letterboxd-rating-minute", "outbound", 60, TimeSpan.FromMinutes(1)),
                new SharedQuotaCall("letterboxd-rating-day", "outbound", 600, TimeSpan.FromDays(1)),
            ],
            _quota.Calls);
    }

    [Fact]
    public async Task FindAsync_QuotaSpent_IsUnavailableWithoutCallingLetterboxd()
    {
        _quota.Allows = false;

        var lookup = await Build(LetterboxdServing(RatedFilmPage)).FindAsync(Inception);

        Assert.Equal(LetterboxdRatingLookup.Unavailable, lookup);
        Assert.Empty(_requests);
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(answer(request));
    }
}
