using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;
using MoviePicker.Api.Infrastructure.Tmdb;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class StreamingLinksEndpointTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string CanalUrl = "https://www.canalplus.com/cinema/barbie/h/1_50001";

    private readonly MoviePickerApplicationFactory _factory;

    public StreamingLinksEndpointTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private HttpClient CreateClientWith(IStreamingLinkSource source) =>
        _factory.WithWebHostBuilder(b => b.ConfigureTestServices(services =>
        {
            services.RemoveAll<IStreamingLinkSource>();
            services.AddSingleton(source);
            services.RemoveAll<ITmdbMovieSearch>();
            services.AddSingleton<ITmdbMovieSearch, StubTmdbMovieSearch>();
        })).CreateClient();

    [Fact]
    public async Task GetStreamingLinks_AnonymousVisitor_GetsTheLinksAndBundles()
    {
        using var client = CreateClientWith(new FakeSource(4_102_001, MovieMediaType.Movie,
            [
                new StreamingOffer("apple", StreamingOfferKind.Rent, "https://tv.apple.com/r", null, 3.99m, "EUR"),
                new StreamingOffer("canalplus", StreamingOfferKind.Addon, CanalUrl, "hbomax", null, null),
            ]));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4102001/streaming-links?mediaType=movie");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        var link = Assert.Single(body.GetProperty("links").EnumerateArray());
        Assert.Equal(2, link.GetProperty("providerId").GetInt32());
        Assert.Equal("rent", link.GetProperty("access").GetString());
        Assert.Equal("https://tv.apple.com/r", link.GetProperty("url").GetString());
        Assert.Equal(3.99m, link.GetProperty("price").GetDecimal());
        Assert.Equal("EUR", link.GetProperty("currency").GetString());
        var bundle = Assert.Single(body.GetProperty("bundles").EnumerateArray());
        Assert.Equal("Canal+", bundle.GetProperty("hostName").GetString());
        Assert.Equal("HBO Max", bundle.GetProperty("includedName").GetString());
        Assert.Equal(1899, bundle.GetProperty("includedProviderId").GetInt32());
        Assert.Equal(CanalUrl, bundle.GetProperty("url").GetString());
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    public async Task GetStreamingLinks_IdThatNoTitleCanHave_IsNotFound(int tmdbId)
    {
        using var client = CreateClientWith(new FakeSource(tmdbId, MovieMediaType.Movie, []));

        var res = await client.GetAsync($"/api/v1/movies/tmdb/{tmdbId}/streaming-links?mediaType=movie");

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task GetStreamingLinks_SourceUnavailable_AnswersWithNothing()
    {
        using var client = CreateClientWith(new FakeSource(4_102_002, MovieMediaType.Tv, null));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4102002/streaming-links?mediaType=tv");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Empty(body.GetProperty("links").EnumerateArray());
        Assert.Empty(body.GetProperty("bundles").EnumerateArray());
    }

    private sealed class FakeSource(int tmdbId, MovieMediaType mediaType, IReadOnlyList<StreamingOffer>? offers) : IStreamingLinkSource
    {
        public Task<IReadOnlyList<StreamingOffer>?> FindAsync(int id, MovieMediaType type, CancellationToken ct = default) =>
            Task.FromResult(id == tmdbId && type == mediaType ? offers : []);
    }
}
