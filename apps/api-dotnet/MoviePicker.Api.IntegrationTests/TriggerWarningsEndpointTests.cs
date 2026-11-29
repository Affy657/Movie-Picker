using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class TriggerWarningsEndpointTests : IClassFixture<MoviePickerApplicationFactory>
{
    private static readonly string[] SuicideAndAnimalDeath = ["suicide", "animalDeath"];
    private static readonly string[] UnknownType = ["spiders"];

    private readonly MoviePickerApplicationFactory _factory;

    public TriggerWarningsEndpointTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private HttpClient CreateClientWith(ITriggerWarningSource source) =>
        _factory.WithWebHostBuilder(b => b.ConfigureTestServices(services =>
        {
            services.RemoveAll<ITriggerWarningSource>();
            services.AddSingleton(source);
        })).CreateClient();

    private static async Task<string[]> WarningsOf(HttpResponseMessage res)
    {
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        return body.GetProperty("warnings").EnumerateArray().Select(w => w.GetString()!).ToArray();
    }

    [Fact]
    public async Task GetTriggerWarnings_AnonymousVisitor_GetsTheWarningsOfTheTitle()
    {
        using var client = CreateClientWith(new FakeSource(4_101_001, MovieMediaType.Movie, [TriggerWarning.AnimalDeath, TriggerWarning.FlashingLights]));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4101001/trigger-warnings?mediaType=movie");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal(["animalDeath", "flashingLights"], await WarningsOf(res));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    public async Task GetTriggerWarnings_IdThatNoTitleCanHave_NeverReachesTheSource(int tmdbId)
    {
        var source = new FakeSource(tmdbId, MovieMediaType.Movie, [TriggerWarning.Suicide]);
        using var client = CreateClientWith(source);

        var res = await client.GetAsync($"/api/v1/movies/tmdb/{tmdbId}/trigger-warnings?mediaType=movie");

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task GetTriggerWarnings_Series_AsksForTheSeries()
    {
        using var client = CreateClientWith(new FakeSource(4_101_002, MovieMediaType.Tv, [TriggerWarning.SelfHarm]));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4101002/trigger-warnings?mediaType=tv");

        Assert.Equal(["selfHarm"], await WarningsOf(res));
    }

    [Fact]
    public async Task GetTriggerWarnings_SourceUnavailable_AnswersWithNoWarning()
    {
        using var client = CreateClientWith(new FakeSource(4_101_003, MovieMediaType.Movie, null));

        var res = await client.GetAsync("/api/v1/movies/tmdb/4101003/trigger-warnings?mediaType=movie");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Empty(await WarningsOf(res));
    }

    [Fact]
    public async Task HiddenTriggerWarnings_AreEmptyByDefault_AndFollowThePatch()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "TriggerPrefs");

        var before = JsonElement.Parse(await client.GetStringAsync("/api/v1/auth/me"));
        var patched = await client.PatchAsJsonAsync("/api/v1/auth/me", new { hiddenTriggerWarnings = SuicideAndAnimalDeath });
        var after = JsonElement.Parse(await client.GetStringAsync("/api/v1/auth/me"));

        Assert.Empty(before.GetProperty("hiddenTriggerWarnings").EnumerateArray());
        Assert.Equal(HttpStatusCode.OK, patched.StatusCode);
        Assert.Equal(
            ["animalDeath", "suicide"],
            after.GetProperty("hiddenTriggerWarnings").EnumerateArray().Select(w => w.GetString()!).ToArray());
    }

    [Fact]
    public async Task HiddenTriggerWarnings_UnknownType_IsRefused()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "TriggerPrefsBad");

        var patched = await client.PatchAsJsonAsync("/api/v1/auth/me", new { hiddenTriggerWarnings = UnknownType });

        Assert.Equal(HttpStatusCode.BadRequest, patched.StatusCode);
    }

    private sealed class FakeSource(int tmdbId, MovieMediaType mediaType, IReadOnlyList<TriggerWarning>? warnings) : ITriggerWarningSource
    {
        public Task<IReadOnlyList<TriggerWarning>?> FindAsync(int id, MovieMediaType type, CancellationToken ct = default) =>
            Task.FromResult(id == tmdbId && type == mediaType ? warnings : []);
    }
}
