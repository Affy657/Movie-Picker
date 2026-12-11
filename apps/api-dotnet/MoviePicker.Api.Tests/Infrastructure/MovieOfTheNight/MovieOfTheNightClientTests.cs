using System.Net;
using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;
using MoviePicker.Api.Infrastructure.MovieOfTheNight;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.MovieOfTheNight;

public sealed class MovieOfTheNightClientTests
{
    private const string ApiKey = "motn_test_key";
    private const int Barbie = 346698;

    private const string BarbieShow = """
        {
          "itemType": "show",
          "showType": "movie",
          "tmdbId": "movie/346698",
          "title": "Barbie",
          "streamingOptions": {
            "fr": [
              {
                "service": { "id": "hbo", "name": "HBO Max" },
                "type": "subscription",
                "link": "https://play.hbomax.com/movie/abc",
                "quality": "uhd",
                "expiresSoon": false
              },
              {
                "service": { "id": "canalplus", "name": "Canal+" },
                "type": "addon",
                "addon": { "id": "hbomax", "name": "HBO Max" },
                "link": "https://www.canalplus.com/cinema/barbie/h/1_50001"
              },
              {
                "service": { "id": "apple", "name": "Apple TV" },
                "type": "rent",
                "link": "https://tv.apple.com/fr/movie/barbie/umc.1",
                "price": { "amount": "3.99", "currency": "EUR", "formatted": "3.99 EUR" }
              },
              {
                "service": { "id": "prime", "name": "Prime Video" },
                "type": "buy",
                "link": "https://www.primevideo.com/detail/0X",
                "price": { "amount": 13.99, "currency": "EUR", "formatted": "13.99 EUR" }
              },
              { "service": { "id": "netflix" }, "type": "unknownKind", "link": "https://www.netflix.com/title/1" },
              { "service": { "id": "netflix" }, "type": "subscription" },
              "garbage"
            ],
            "us": [
              { "service": { "id": "netflix" }, "type": "subscription", "link": "https://www.netflix.com/title/us" }
            ]
          }
        }
        """;

    private readonly List<HttpRequestMessage> _requests = [];
    private readonly RecordingSharedQuota _quota = new();

    private MovieOfTheNightClient Build(Func<HttpRequestMessage, HttpResponseMessage> answer, string? apiKey = ApiKey, TimeSpan? timeout = null)
    {
        var handler = new RecordingHandler(request =>
        {
            _requests.Add(request);
            return answer(request);
        });
        var http = new HttpClient(handler)
        {
            BaseAddress = new Uri("https://api.movieofthenight.com/v4/"),
            Timeout = timeout ?? TimeSpan.FromSeconds(100),
        };
        return new MovieOfTheNightClient(
            http,
            Options.Create(new MoviePickerOptions { MovieOfTheNightApiKey = apiKey }),
            _quota,
            NullLogger<MovieOfTheNightClient>.Instance);
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    [Fact]
    public async Task FindAsync_ReadsTheFrenchOffers()
    {
        var offers = await Build(_ => Json(BarbieShow)).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Equal(
            [
                new StreamingOffer("hbo", StreamingOfferKind.Subscription, "https://play.hbomax.com/movie/abc", null, null, null),
                new StreamingOffer("canalplus", StreamingOfferKind.Addon, "https://www.canalplus.com/cinema/barbie/h/1_50001", "hbomax", null, null),
                new StreamingOffer("apple", StreamingOfferKind.Rent, "https://tv.apple.com/fr/movie/barbie/umc.1", null, 3.99m, "EUR"),
                new StreamingOffer("prime", StreamingOfferKind.Buy, "https://www.primevideo.com/detail/0X", null, 13.99m, "EUR"),
            ],
            offers);
    }

    [Theory]
    [InlineData(MovieMediaType.Movie, "/v4/shows/movie%2F346698?country=fr")]
    [InlineData(MovieMediaType.Tv, "/v4/shows/tv%2F346698?country=fr")]
    public async Task FindAsync_AsksForTheTitleByItsTmdbIdWithTheKey(MovieMediaType mediaType, string expectedPath)
    {
        await Build(_ => Json(BarbieShow)).FindAsync(Barbie, mediaType);

        var request = Assert.Single(_requests);
        Assert.Equal(expectedPath, request.RequestUri!.PathAndQuery);
        Assert.Equal(ApiKey, request.Headers.GetValues("X-API-Key").Single());
    }

    [Fact]
    public async Task FindAsync_TitleUnknownToTheService_GivesNoOffer()
    {
        var offers = await Build(_ => Json("""{"message":"not found"}""", HttpStatusCode.NotFound)).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.NotNull(offers);
        Assert.Empty(offers);
    }

    [Fact]
    public async Task FindAsync_NoFrenchOffer_GivesNoOffer()
    {
        var offers = await Build(_ => Json("""{"streamingOptions":{"us":[]}}""")).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.NotNull(offers);
        Assert.Empty(offers);
    }

    [Fact]
    public async Task FindAsync_WithoutApiKey_IsUnavailableWithoutCallingTheService()
    {
        var offers = await Build(_ => Json(BarbieShow), apiKey: null).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Null(offers);
        Assert.Empty(_requests);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    [InlineData(HttpStatusCode.Unauthorized)]
    public async Task FindAsync_ServiceRefuses_IsUnavailable(HttpStatusCode status)
    {
        var offers = await Build(_ => Json("""{"message":"x"}""", status)).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Null(offers);
    }

    [Fact]
    public async Task FindAsync_UnreadableAnswer_IsUnavailable()
    {
        var offers = await Build(_ => Json("<html>")).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Null(offers);
    }

    [Fact]
    public async Task FindAsync_NetworkFailure_IsUnavailable()
    {
        var offers = await Build(_ => throw new HttpRequestException("down")).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Null(offers);
    }

    [Fact(Timeout = 10_000)]
    public async Task FindAsync_BodyThatStallsPastTheTimeout_IsUnavailable()
    {
        var client = Build(_ => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StallingContent() }, timeout: TimeSpan.FromMilliseconds(200));

        var offers = await client.FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Null(offers);
    }

    [Fact]
    public async Task FindAsync_TakesFromTheSharedQuotaPerMinuteAndPerDay()
    {
        await Build(_ => Json(BarbieShow)).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Equal(
            [
                new SharedQuotaCall("movie-of-the-night-minute", "outbound", 10, TimeSpan.FromMinutes(1)),
                new SharedQuotaCall("movie-of-the-night-day", "outbound", 30, TimeSpan.FromDays(1)),
            ],
            _quota.Calls);
    }

    [Fact]
    public async Task FindAsync_QuotaSpent_IsUnavailableWithoutCallingTheService()
    {
        _quota.Allows = false;

        var offers = await Build(_ => Json(BarbieShow)).FindAsync(Barbie, MovieMediaType.Movie);

        Assert.Null(offers);
        Assert.Empty(_requests);
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(answer(request));
    }

    private sealed class StallingContent : HttpContent
    {
        protected override Task SerializeToStreamAsync(Stream stream, System.Net.TransportContext? context) =>
            SerializeToStreamAsync(stream, context, CancellationToken.None);

        protected override Task SerializeToStreamAsync(Stream stream, System.Net.TransportContext? context, CancellationToken cancellationToken) =>
            Task.Delay(Timeout.Infinite, cancellationToken);

        protected override bool TryComputeLength(out long length)
        {
            length = 0;
            return false;
        }
    }
}
