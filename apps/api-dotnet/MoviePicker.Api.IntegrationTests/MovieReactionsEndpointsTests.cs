using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class MovieReactionsEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private readonly MoviePickerApplicationFactory _factory;

    public MovieReactionsEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private sealed record Night(string Slug, string HostParticipantId, string MovieId)
    {
        public string MoviePath => $"/api/v1/events/{Slug}/movies/{MovieId}";
    }

    private static async Task<Night> NightWithAMovieAsync(HttpClient host)
    {
        var create = await host.PostAsJsonAsync(
            "/api/v1/events",
            new { title = "Soirée réactions", date = TestDates.Upcoming, time = "20:00" });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var created = await create.Content.ReadFromJsonAsync<JsonElement>();
        var slug = created.GetProperty("slug").GetString()!;
        var participantId = created.GetProperty("creatorParticipant").GetProperty("_id").GetString()!;
        var add = await host.PostAsJsonAsync(
            $"/api/v1/events/{slug}/movies",
            new { tmdbId = 603, title = "The Matrix", year = "1999", posterPath = (string?)null, participantId });
        add.EnsureSuccessStatusCode();
        var movieId = (await add.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("_id").GetString()!;
        return new Night(slug, participantId, movieId);
    }

    private static Task<HttpResponseMessage> ReactAsync(HttpClient client, Night night, object body) =>
        client.PutAsJsonAsync($"{night.MoviePath}/reactions", body);

    private static Task<HttpResponseMessage> UnreactAsync(HttpClient client, Night night, object body) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Delete, $"{night.MoviePath}/reactions")
        {
            Content = JsonContent.Create(body)
        });

    private static async Task<(JsonElement Reactions, string? ETag)> ReadReactionsAsync(HttpClient client, Night night)
    {
        var response = await client.GetAsync($"/api/v1/events/{night.Slug}/movies?participantId={night.HostParticipantId}");
        response.EnsureSuccessStatusCode();
        var movies = await response.Content.ReadFromJsonAsync<JsonElement>();
        var movie = movies.EnumerateArray().Single(m => m.GetProperty("_id").GetString() == night.MovieId);
        return (movie.GetProperty("reactions"), response.Headers.ETag?.Tag);
    }

    [Fact]
    public async Task TheOwner_ReactsThenTakesItBack_AndTheNightViewChangesEachTime()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await NightWithAMovieAsync(host);
        var (_, before) = await ReadReactionsAsync(host, night);

        var react = await ReactAsync(host, night, new { participantId = night.HostParticipantId, reaction = "fire" });

        Assert.Equal(HttpStatusCode.NoContent, react.StatusCode);
        var (reactions, afterReact) = await ReadReactionsAsync(host, night);
        var fire = Assert.Single(reactions.EnumerateArray());
        Assert.Equal("fire", fire.GetProperty("reaction").GetString());
        Assert.Equal(1, fire.GetProperty("count").GetInt32());
        Assert.True(fire.GetProperty("mine").GetBoolean());
        Assert.Single(fire.GetProperty("pseudos").EnumerateArray());
        Assert.NotEqual(before, afterReact);

        var unreact = await UnreactAsync(host, night, new { participantId = night.HostParticipantId, reaction = "fire" });

        Assert.Equal(HttpStatusCode.NoContent, unreact.StatusCode);
        var (emptied, afterUnreact) = await ReadReactionsAsync(host, night);
        Assert.Empty(emptied.EnumerateArray());
        Assert.NotEqual(afterReact, afterUnreact);
    }

    [Fact]
    public async Task AnUnknownReaction_IsRefused()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await NightWithAMovieAsync(host);

        var response = await ReactAsync(host, night, new { participantId = night.HostParticipantId, reaction = "clown" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task AReactionGivenAsANumberOutsideThePalette_IsRefused()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await NightWithAMovieAsync(host);

        var response = await ReactAsync(host, night, new { participantId = night.HostParticipantId, reaction = 99 });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var (reactions, _) = await ReadReactionsAsync(host, night);
        Assert.Empty(reactions.EnumerateArray());
    }

    [Fact]
    public async Task AGuest_CannotReactWithTheParticipationOfAnotherAccount()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var guest = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await NightWithAMovieAsync(host);
        (await guest.PostAsJsonAsync($"/api/v1/events/{night.Slug}/join", new { pseudo = "Invité" })).EnsureSuccessStatusCode();

        var response = await ReactAsync(guest, night, new { participantId = night.HostParticipantId, reaction = "love" });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(ErrorCodes.ReactionOwnParticipationOnly, body.GetProperty("reason").GetString());
        var (reactions, _) = await ReadReactionsAsync(host, night);
        Assert.Empty(reactions.EnumerateArray());
    }

    [Fact]
    public async Task AVisitorWithoutAccount_IsAskedToSignIn()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var night = await NightWithAMovieAsync(host);
        using var visitor = _factory.CreateClient();

        var response = await ReactAsync(visitor, night, new { participantId = night.HostParticipantId, reaction = "love" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
