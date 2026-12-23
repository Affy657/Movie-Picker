using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class LetterboxdImportEndpointsTests : IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private const string Root = "/api/v1/users/me/letterboxd-import";
    private const string StubFilm = "Film E2E Stub";
    private const int StubFilmId = 999_001;
    private const string OtherStubFilm = "Autre film test";
    private const int OtherStubFilmId = 999_002;

    private static readonly int[] AmbiguousRow = [2];
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(20);

    private readonly WebApplicationFactory<Program> _host;
    private readonly HeldLetterboxd _letterboxd = new();

    public LetterboxdImportEndpointsTests(MoviePickerApplicationFactory factory)
    {
        _host = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
        {
            services.RemoveAll<ILetterboxdWatchlistClient>();
            services.AddSingleton<ILetterboxdWatchlistClient>(_letterboxd);
        }));
    }

    public void Dispose() => _host.Dispose();

    private sealed class HeldLetterboxd : ILetterboxdWatchlistClient
    {
        public TaskCompletionSource Answer { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public async Task<LetterboxdFilmsSnapshot> GetWatchlistAsync(string username, CancellationToken ct = default)
        {
            await Answer.Task.WaitAsync(ct);
            return new([new LetterboxdFilm("film-e2e-stub", StubFilm, "2024")], true);
        }

        public Task<LetterboxdFilmsSnapshot> GetWatchedFilmsAsync(string username, CancellationToken ct = default) =>
            Task.FromResult(LetterboxdFilmsSnapshot.WithoutCounter(
                [
                    new LetterboxdFilm("autre-film-test", OtherStubFilm, "2023", Rating: 8, WatchedOn: new DateOnly(2026, 11, 1)),
                    new LetterboxdFilm("titre-ambigu", "Titre ambigu", "2020", Rating: 5)
                ]));
    }

    private async Task<HttpClient> SignedInAsync(bool connected = true)
    {
        var client = _host.CreateClient();
        var registered = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = $"u{Guid.NewGuid():N}@test.local", Password = "abcd1234", DisplayName = "Cinéphile" });
        registered.EnsureSuccessStatusCode();
        IntegrationTestAuth.ApplySessionCookie(client, registered);
        if (connected)
            await BodyAsync(await client.PatchAsJsonAsync("/api/v1/auth/me", new { letterboxdUsername = "cinephile" }));
        return client;
    }

    private static async Task<JsonElement> BodyAsync(HttpResponseMessage response)
    {
        Assert.True(response.IsSuccessStatusCode, await response.Content.ReadAsStringAsync());
        return JsonElement.Parse(await response.Content.ReadAsStringAsync());
    }

    private static async Task<JsonElement> FinishedAsync(HttpClient client, string kind)
    {
        var deadline = DateTimeOffset.UtcNow + Patience;
        while (true)
        {
            var import = (await BodyAsync(await client.GetAsync(Root))).GetProperty(kind);
            if (import.GetProperty("status").GetString() is not ("running" or "waiting"))
                return import;
            Assert.True(DateTimeOffset.UtcNow < deadline, $"the import is still {import}");
            await Task.Delay(50);
        }
    }

    private static List<(string?, int, int)> ListsOf(JsonElement import) =>
        [.. import.GetProperty("lists").EnumerateArray().Select(list => (
            list.GetProperty("target").GetString(),
            list.GetProperty("added").GetInt32(),
            list.GetProperty("pendingChoices").GetArrayLength()))];

    [Fact]
    public async Task Sync_AnswersWhileLetterboxdIsStillRead_ThenReportsBothLists()
    {
        var client = await SignedInAsync();

        var response = await client.PostAsync($"{Root}/sync", null);
        var started = await BodyAsync(response);
        var again = await BodyAsync(await client.PostAsync($"{Root}/sync", null));
        var running = (await BodyAsync(await client.GetAsync(Root))).GetProperty("sync");
        _letterboxd.Answer.SetResult();
        var finished = await FinishedAsync(client, "sync");

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.False(started.GetProperty("skipped").GetBoolean());
        Assert.Equal(started.GetProperty("import").GetProperty("id").GetString(), again.GetProperty("import").GetProperty("id").GetString());
        Assert.Equal(("running", "reading"), (running.GetProperty("status").GetString(), running.GetProperty("phase").GetString()));
        Assert.Equal(
            ("succeeded", 3, 3),
            (finished.GetProperty("status").GetString(), finished.GetProperty("done").GetInt32(), finished.GetProperty("total").GetInt32()));
        Assert.Equal([("watchlist", 1, 0), ("watched", 1, 1)], ListsOf(finished));

        var skipped = await client.PostAsync($"{Root}/sync?automatic=true", null);
        Assert.Equal(HttpStatusCode.OK, skipped.StatusCode);
        Assert.True((await BodyAsync(skipped)).GetProperty("skipped").GetBoolean());
    }

    [Fact]
    public async Task Export_IsImportedInTheBackground_AndItsChoicesStayUntilTheyAreConfirmed()
    {
        var client = await SignedInAsync(connected: false);

        var response = await client.PostAsJsonAsync($"{Root}/export", new
        {
            watched = new object[]
            {
                new { title = OtherStubFilm, year = "2023", rating = 8, watchedOn = "2025-01-31" },
                new { title = "Titre ambigu", year = "2020" }
            },
            watchlist = new[] { new { title = StubFilm, year = "2024" } }
        });
        var finished = await FinishedAsync(client, "export");

        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Equal([("watchlist", 1, 0), ("watched", 1, 1)], ListsOf(finished).OrderByDescending(list => list.Item1));
        var status = await BodyAsync(await client.GetAsync($"/api/v1/watched/{OtherStubFilmId}"));
        Assert.Equal(("elsewhere", 8), (status.GetProperty("status").GetString(), status.GetProperty("rating").GetInt32()));

        await BodyAsync(await client.PostAsJsonAsync("/api/v1/letterboxd/confirm", new
        {
            selections = Array.Empty<object>(),
            watchedSelections = new[] { new { tmdbId = StubFilmId, mediaType = "movie", title = StubFilm, year = "2024" } },
            remainingUnresolvedCount = 0,
            fromExport = true,
            resolvedRows = AmbiguousRow
        }));

        Assert.All(ListsOf(await FinishedAsync(client, "export")), list => Assert.Equal(0, list.Item3));
    }

    [Fact]
    public async Task Export_WithATitleOrADateOutOfBounds_IsRefused()
    {
        var client = await SignedInAsync(connected: false);

        var untitled = await client.PostAsJsonAsync($"{Root}/export", new { watched = new[] { new { title = "", year = "2024" } } });
        var nothing = await client.PostAsJsonAsync($"{Root}/export", new { watched = new object?[] { null } });

        Assert.Equal((HttpStatusCode.BadRequest, HttpStatusCode.BadRequest), (untitled.StatusCode, nothing.StatusCode));
        Assert.Equal(JsonValueKind.Null, (await BodyAsync(await client.GetAsync(Root))).GetProperty("export").ValueKind);
    }
}
