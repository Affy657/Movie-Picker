using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class LetterboxdTopEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string TopRoute = "/api/v1/movies/letterboxd-top";

    private const string SavedListsRoute = "/api/v1/saved-lists";

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private readonly MoviePickerApplicationFactory _factory;

    public LetterboxdTopEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private async Task RankingIsAsync(params (int Rank, int TmdbId)[] films)
    {
        using var scope = _factory.Services.CreateScope();
        var repository = scope.ServiceProvider.GetRequiredService<ILetterboxdTopRepository>();
        await repository.SaveRankingAsync(new LetterboxdTopRanking(
            DateTimeOffset.UtcNow,
            DateTimeOffset.UtcNow,
            [
                .. films.Select(film => new LetterboxdTopEntry(film.Rank, $"film-{film.TmdbId}", new LetterboxdTopFilm
                {
                    TmdbId = film.TmdbId,
                    Year = "1962",
                    GenreIds = [18],
                    French = new LetterboxdTopTitle($"Titre {film.TmdbId}", null),
                    English = new LetterboxdTopTitle($"Title {film.TmdbId}", null)
                }))
            ]));
    }

    [Fact]
    public async Task GetTop_ServesTheFilmsInLetterboxdOrder()
    {
        var source = new FakeTopSource(("high-and-low", 12_493), ("seven-samurai", 346));
        using var client = _factory.WithWebHostBuilder(b => b.ConfigureTestServices(services =>
        {
            services.RemoveAll<ILetterboxdTopSource>();
            services.AddSingleton<ILetterboxdTopSource>(source);
        })).CreateClient();

        var response = await client.GetAsync(TopRoute);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var top = (await response.Content.ReadFromJsonAsync<LetterboxdTopResponse>(Json))!;
        Assert.True(top.Ready);
        Assert.Equal([(1, 12_493), (2, 346)], top.Items.Select(item => (item.Rank ?? 0, item.Id)));
        Assert.Equal(LetterboxdTopRanking.ListUrl, top.Url);
    }

    [Fact]
    public async Task GetRanks_ServesOnlyTheTmdbIdAndRankOfEachFilm()
    {
        await RankingIsAsync((1, 12_493), (2, 346));
        using var client = _factory.CreateClient();

        var response = await client.GetAsync($"{TopRoute}/ranks");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = JsonElement.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(body.GetProperty("ready").GetBoolean());
        Assert.Equal(
            ["""{"id":12493,"rank":1}""", """{"id":346,"rank":2}"""],
            body.GetProperty("ranks").EnumerateArray().Select(rank => rank.GetRawText()));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("501")]
    public async Task GetTop_LimitOutsideTheRanking_IsRefused(string limit)
    {
        using var client = _factory.CreateClient();

        var response = await client.GetAsync($"{TopRoute}?limit={limit}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task SavingTheTop_ThenTurningRanksOff_IsKeptOnTheSavedList()
    {
        await RankingIsAsync((1, 12_493), (2, 346));
        using var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Kurosawa");

        var saved = await client.PostAsJsonAsync(SavedListsRoute, new { sourceType = "letterboxdTop", sourceId = "top-500" });
        Assert.Equal(HttpStatusCode.Created, saved.StatusCode);
        var summary = (await saved.Content.ReadFromJsonAsync<SavedListSummaryResponse>(Json))!;
        Assert.Equal(("Top 500 Letterboxd", 2, true), (summary.Name, summary.ItemCount, summary.ShowsRanksOnCards));

        var patched = await client.PatchAsJsonAsync($"{SavedListsRoute}/{summary.Id}", new { showsRanksOnCards = false });

        Assert.Equal(HttpStatusCode.NoContent, patched.StatusCode);
        var lists = (await client.GetFromJsonAsync<SavedListsResponse>(SavedListsRoute, Json))!;
        Assert.False(Assert.Single(lists.Items).ShowsRanksOnCards);
    }

    [Fact]
    public async Task PatchingAnUnknownSavedList_IsNotFound()
    {
        using var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Ozu");

        var patched = await client.PatchAsJsonAsync($"{SavedListsRoute}/0123456789abcdef01234567", new { showsRanksOnCards = false });

        Assert.Equal(HttpStatusCode.NotFound, patched.StatusCode);
    }

    private sealed class FakeTopSource(params (string Slug, int TmdbId)[] films) : ILetterboxdTopSource
    {
        public Task<LetterboxdTopListing?> ReadListingAsync(CancellationToken ct = default) =>
            Task.FromResult<LetterboxdTopListing?>(new LetterboxdTopListing(
                DateTimeOffset.UtcNow,
                [.. films.Select((film, index) => new LetterboxdListedFilm(index + 1, film.Slug))]));

        public Task<LetterboxdFilmLookup> FindFilmAsync(string slug, CancellationToken ct = default) =>
            Task.FromResult(films.FirstOrDefault(film => film.Slug == slug) is { Slug: not null } match
                ? LetterboxdFilmLookup.Movie(match.TmdbId)
                : LetterboxdFilmLookup.NotAMovie);
    }
}
