using System.Net;
using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;
using MoviePicker.Api.Infrastructure.DoesTheDogDie;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.DoesTheDogDie;

public sealed class DoesTheDogDieClientTests
{
    private const string ApiKey = "ddd_test_key";
    private const int TmdbId = 22660;

    private const string OldYellerSearch = """
        [
          { "id": 99, "name": "Old Yeller", "itemTypeName": "TV", "tmdbId": 22660 },
          { "id": 10752, "name": "Old Yeller", "itemTypeName": "Movie", "tmdbId": 22660 }
        ]
        """;

    private const string OldYellerItem = """
        {
          "id": 10752,
          "name": "Old Yeller",
          "topicItemStats": [
            { "topicId": 153, "topicName": "a dog dies", "yesSum": 206, "noSum": 11 },
            { "topicId": 187, "topicName": "there's suicide", "yesSum": 4, "noSum": 9 },
            { "topicId": 201, "topicName": "someone vomits", "yesSum": 3, "noSum": 0 }
          ]
        }
        """;

    private readonly List<HttpRequestMessage> _requests = [];
    private readonly RecordingSharedQuota _quota = new();

    private DoesTheDogDieClient Build(Func<HttpRequestMessage, HttpResponseMessage> answer, string? apiKey = ApiKey)
    {
        var handler = new RecordingHandler(request =>
        {
            _requests.Add(request);
            return answer(request);
        });
        var http = new HttpClient(handler) { BaseAddress = new Uri("https://www.doesthedogdie.com/") };
        return new DoesTheDogDieClient(
            http,
            Options.Create(new MoviePickerOptions { DoesTheDogDieApiKey = apiKey }),
            _quota,
            NullLogger<DoesTheDogDieClient>.Instance);
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static HttpResponseMessage OldYeller(HttpRequestMessage request) =>
        request.RequestUri!.AbsolutePath == "/api/v3/items" ? Json(OldYellerSearch) : Json(OldYellerItem);

    [Fact]
    public async Task FindAsync_ConfirmedTopics_GiveTheirWarnings()
    {
        var warnings = await Build(OldYeller).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Equal([TriggerWarning.AnimalDeath, TriggerWarning.Vomiting], warnings);
    }

    [Fact]
    public async Task FindAsync_LooksTheTitleUpByItsTmdbIdThenReadsTheMatchingItem()
    {
        await Build(OldYeller).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Equal(2, _requests.Count);
        Assert.Equal("/api/v3/items?tmdb=22660", _requests[0].RequestUri!.PathAndQuery);
        Assert.Equal("/api/v3/items/10752", _requests[1].RequestUri!.PathAndQuery);
        Assert.All(_requests, request => Assert.Equal(ApiKey, request.Headers.GetValues("X-API-KEY").Single()));
    }

    [Fact]
    public async Task FindAsync_Series_ReadsTheTvItem()
    {
        await Build(OldYeller).FindAsync(TmdbId, MovieMediaType.Tv);

        Assert.Equal("/api/v3/items/99", _requests[1].RequestUri!.PathAndQuery);
    }

    [Fact]
    public async Task FindAsync_TitleUnknownToTheSite_GivesNoWarningWithoutReadingAnItem()
    {
        var warnings = await Build(_ => Json("[]")).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.NotNull(warnings);
        Assert.Empty(warnings);
        Assert.Single(_requests);
    }

    [Fact]
    public async Task FindAsync_WithoutApiKey_IsUnavailableWithoutCallingTheSite()
    {
        var warnings = await Build(OldYeller, apiKey: null).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Null(warnings);
        Assert.Empty(_requests);
    }

    [Theory]
    [InlineData(HttpStatusCode.InternalServerError)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    [InlineData(HttpStatusCode.Unauthorized)]
    public async Task FindAsync_SiteRefuses_IsUnavailable(HttpStatusCode status)
    {
        var warnings = await Build(_ => Json("""{"error":"x"}""", status)).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Null(warnings);
    }

    [Fact]
    public async Task FindAsync_UnreadableAnswer_IsUnavailable()
    {
        var warnings = await Build(_ => Json("<html>")).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Null(warnings);
    }

    [Fact]
    public async Task FindAsync_NetworkFailure_IsUnavailable()
    {
        var warnings = await Build(_ => throw new HttpRequestException("down")).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Null(warnings);
    }

    [Fact]
    public async Task FindAsync_EachCallToTheSite_TakesFromTheSharedQuotaPerMinuteAndPerDay()
    {
        await Build(OldYeller).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Equal(
            [
                new SharedQuotaCall("does-the-dog-die-minute", "outbound", 25, TimeSpan.FromMinutes(1)),
                new SharedQuotaCall("does-the-dog-die-day", "outbound", 160, TimeSpan.FromDays(1)),
                new SharedQuotaCall("does-the-dog-die-minute", "outbound", 25, TimeSpan.FromMinutes(1)),
                new SharedQuotaCall("does-the-dog-die-day", "outbound", 160, TimeSpan.FromDays(1)),
            ],
            _quota.Calls);
    }

    [Fact]
    public async Task FindAsync_QuotaSpent_IsUnavailableWithoutCallingTheSite()
    {
        _quota.Allows = false;

        var warnings = await Build(OldYeller).FindAsync(TmdbId, MovieMediaType.Movie);

        Assert.Null(warnings);
        Assert.Empty(_requests);
    }

    private sealed class RecordingHandler(Func<HttpRequestMessage, HttpResponseMessage> answer) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(answer(request));
    }
}
