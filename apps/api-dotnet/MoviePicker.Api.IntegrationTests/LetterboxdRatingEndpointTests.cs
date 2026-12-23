using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.Ports;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class LetterboxdRatingEndpointTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string FilmUrl = "https://letterboxd.com/film/the-test-film/";

    private readonly MoviePickerApplicationFactory _factory;

    public LetterboxdRatingEndpointTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private HttpClient CreateClientWith(ILetterboxdRatingSource source) =>
        _factory.WithWebHostBuilder(b => b.ConfigureTestServices(services =>
        {
            services.RemoveAll<ILetterboxdRatingSource>();
            services.AddSingleton(source);
        })).CreateClient();

    [Fact]
    public async Task GetLetterboxdRating_AnonymousVisitor_GetsTheRatingOfTheFilm()
    {
        using var client = CreateClientWith(new FakeSource(4_102_001, LetterboxdRatingLookup.Found(new LetterboxdRating(3.95, 120_431, FilmUrl))));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4102001/letterboxd-rating");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var rating = (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("rating");
        Assert.Equal(3.95, rating.GetProperty("average").GetDouble());
        Assert.Equal(120_431, rating.GetProperty("count").GetInt32());
        Assert.Equal(FilmUrl, rating.GetProperty("url").GetString());
    }

    [Fact]
    public async Task GetLetterboxdRating_SourceUnavailable_AnswersWithoutRating()
    {
        using var client = CreateClientWith(new FakeSource(4_102_002, LetterboxdRatingLookup.Unavailable));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4102002/letterboxd-rating");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("rating").ValueKind);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    public async Task GetLetterboxdRating_IdThatNoFilmCanHave_NeverReachesTheSource(int tmdbId)
    {
        var source = new FakeSource(tmdbId, LetterboxdRatingLookup.NotRated);
        using var client = CreateClientWith(source);

        var res = await client.GetAsync($"/api/v1/movies/tmdb/{tmdbId}/letterboxd-rating");

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
        Assert.Equal(0, source.Calls);
    }

    private sealed class FakeSource(int tmdbId, LetterboxdRatingLookup lookup) : ILetterboxdRatingSource
    {
        private int _calls;

        public int Calls => _calls;

        public Task<LetterboxdRatingLookup> FindAsync(LetterboxdRatedFilm film, CancellationToken ct = default)
        {
            Interlocked.Increment(ref _calls);
            return Task.FromResult(film.TmdbId == tmdbId ? lookup : LetterboxdRatingLookup.NotRated);
        }
    }
}
