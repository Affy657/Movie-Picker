using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AutomaticSeenMarksEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const int Matrix = 603;

    private readonly MoviePickerApplicationFactory _factory;

    public AutomaticSeenMarksEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private sealed record Night(string Slug, string HostParticipantId);

    private static async Task<Night> OpenNightAsync(HttpClient host)
    {
        var create = await host.PostAsJsonAsync(
            "/api/v1/events",
            new { title = "Soirée déjà vu", date = TestDates.Upcoming, time = "20:00" });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<JsonElement>();
        return new Night(
            created.GetProperty("slug").GetString()!,
            created.GetProperty("creatorParticipant").GetProperty("_id").GetString()!);
    }

    private static async Task<string> JoinAsync(HttpClient guest, Night night, string pseudo)
    {
        var join = await guest.PostAsJsonAsync($"/api/v1/events/{night.Slug}/join", new { pseudo });
        join.EnsureSuccessStatusCode();
        return (await join.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("participant").GetProperty("_id").GetString()!;
    }

    private static async Task MarkWatchedAsync(HttpClient client) =>
        (await client.PostAsJsonAsync("/api/v1/watched", new { tmdbId = Matrix, title = "The Matrix", year = "1999" })).EnsureSuccessStatusCode();

    private static async Task ProposeAsync(HttpClient host, Night night) =>
        (await host.PostAsJsonAsync(
            $"/api/v1/events/{night.Slug}/movies",
            new { tmdbId = Matrix, title = "The Matrix", year = "1999", posterPath = (string?)null, participantId = night.HostParticipantId }))
        .EnsureSuccessStatusCode();

    private static async Task<JsonElement> ReadMatrixAsync(HttpClient client, Night night, string participantId)
    {
        var response = await client.GetAsync($"/api/v1/events/{night.Slug}/movies?participantId={participantId}");
        response.EnsureSuccessStatusCode();
        var movies = await response.Content.ReadFromJsonAsync<JsonElement>();
        return movies.EnumerateArray().Single(m => m.GetProperty("tmdbId").GetInt32() == Matrix);
    }

    [Fact]
    public async Task AFilmProposedToAGuestWhoAlreadyWatchedIt_IsMarkedSeenForThemAutomatically()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var guest = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await OpenNightAsync(host);
        var guestId = await JoinAsync(guest, night, "Léa");
        await MarkWatchedAsync(guest);

        await ProposeAsync(host, night);

        var asGuest = await ReadMatrixAsync(guest, night, guestId);
        Assert.Equal(1, asGuest.GetProperty("seenCount").GetInt32());
        Assert.Equal(["Léa"], asGuest.GetProperty("seenByPseudos").EnumerateArray().Select(p => p.GetString()));
        Assert.True(asGuest.GetProperty("mySeenAutomatic").GetBoolean());
        var asHost = await ReadMatrixAsync(host, night, night.HostParticipantId);
        Assert.False(asHost.GetProperty("mySeenAutomatic").GetBoolean());
    }

    [Fact]
    public async Task AGuestWhoJoinsAfterTheProposal_IsMarkedSeenOnTheFilmsTheyWatched()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var guest = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await OpenNightAsync(host);
        await ProposeAsync(host, night);
        await MarkWatchedAsync(guest);

        var guestId = await JoinAsync(guest, night, "Léa");

        Assert.True((await ReadMatrixAsync(guest, night, guestId)).GetProperty("mySeenAutomatic").GetBoolean());
    }

    [Fact]
    public async Task AnAutomaticMarkTakenBack_IsGoneLikeAnyMark()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var guest = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await OpenNightAsync(host);
        var guestId = await JoinAsync(guest, night, "Léa");
        await MarkWatchedAsync(guest);
        await ProposeAsync(host, night);
        var movieId = (await ReadMatrixAsync(guest, night, guestId)).GetProperty("_id").GetString();

        var unmark = await guest.SendAsync(new HttpRequestMessage(HttpMethod.Delete, $"/api/v1/events/{night.Slug}/movies/{movieId}/seen")
        {
            Content = JsonContent.Create(new { participantId = guestId })
        });

        unmark.EnsureSuccessStatusCode();
        var after = await ReadMatrixAsync(guest, night, guestId);
        Assert.Equal(0, after.GetProperty("seenCount").GetInt32());
        Assert.False(after.GetProperty("mySeenAutomatic").GetBoolean());
    }

    [Fact]
    public async Task AGuestWhoseWatchedFilmsArePrivate_IsNotMarked()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var guest = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await OpenNightAsync(host);
        var guestId = await JoinAsync(guest, night, "Léa");
        await MarkWatchedAsync(guest);
        (await guest.PatchAsJsonAsync("/api/v1/auth/me", new { isWatchedPublic = false })).EnsureSuccessStatusCode();

        await ProposeAsync(host, night);

        Assert.Equal(0, (await ReadMatrixAsync(guest, night, guestId)).GetProperty("seenCount").GetInt32());
    }
}
