using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class GuestParticipationEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private readonly MoviePickerApplicationFactory _factory;

    public GuestParticipationEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private sealed record Night(HttpClient Host, string Slug, string MovieId);

    private sealed record Guest(HttpClient Client, string ParticipantId, string ReturnToken);

    private async Task<Night> NightWithAMovieAsync(string title)
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Léa");
        var create = await host.PostAsJsonAsync("/api/v1/events", new { title, date = TestDates.Upcoming, time = "21:00" });
        create.EnsureSuccessStatusCode();
        var created = await create.Content.ReadFromJsonAsync<JsonElement>();
        var slug = created.GetProperty("slug").GetString()!;
        var hostParticipantId = created.GetProperty("creatorParticipant").GetProperty("_id").GetString()!;
        var add = await host.PostAsJsonAsync(
            $"/api/v1/events/{slug}/movies",
            new { tmdbId = 603, title = "The Matrix", year = "1999", posterPath = (string?)null, participantId = hostParticipantId });
        add.EnsureSuccessStatusCode();
        var movieId = (await add.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("_id").GetString()!;
        return new Night(host, slug, movieId);
    }

    private static Task<HttpResponseMessage> GuestJoinAsync(HttpClient client, string slug, string pseudo) =>
        client.PostAsJsonAsync($"/api/v1/events/{slug}/guest-join", new { pseudo });

    private async Task<Guest> JoinAsGuestAsync(string slug, string pseudo)
    {
        var client = _factory.CreateClient();
        var join = await GuestJoinAsync(client, slug, pseudo);
        Assert.Equal(HttpStatusCode.Created, join.StatusCode);
        IntegrationTestAuth.ApplySessionCookie(client, join);
        var body = await join.Content.ReadFromJsonAsync<JsonElement>();
        return new Guest(
            client,
            body.GetProperty("participant").GetProperty("_id").GetString()!,
            body.GetProperty("returnToken").GetString()!);
    }

    private static async Task<JsonElement> DetailAsync(HttpClient client, string slug)
    {
        var res = await client.GetAsync($"/api/v1/events/slug/{slug}");
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static JsonElement ParticipantNamed(JsonElement detail, string pseudo) =>
        detail.GetProperty("participants").EnumerateArray().Single(p => p.GetProperty("pseudo").GetString() == pseudo);

    private static Task<HttpResponseMessage> VoteAsync(HttpClient client, Night night, string participantId) =>
        client.PostAsJsonAsync($"/api/v1/events/{night.Slug}/movies/{night.MovieId}/vote", new { participantId, value = 1 });

    private static async Task<int> UpVotesAsync(HttpClient client, Night night)
    {
        var movies = JsonElement.Parse(await client.GetStringAsync($"/api/v1/events/{night.Slug}/movies"));
        var movie = movies.EnumerateArray().Single(m => m.GetProperty("_id").GetString() == night.MovieId);
        return movie.GetProperty("up").GetInt32();
    }

    private static async Task<JsonElement> MeAsync(HttpClient client)
    {
        var res = await client.GetAsync("/api/v1/auth/me");
        res.EnsureSuccessStatusCode();
        return await res.Content.ReadFromJsonAsync<JsonElement>();
    }

    private static async Task<HttpResponseMessage> RegisterAsync(HttpClient client, string displayName)
    {
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = $"u{Guid.NewGuid():N}@test.local", Password = "abcd1234", DisplayName = displayName });
        reg.EnsureSuccessStatusCode();
        IntegrationTestAuth.ApplySessionCookie(client, reg);
        return reg;
    }

    [Fact]
    public async Task AVisitorJoinsWithAFirstName_VotesAndAppearsAsAGuest()
    {
        var night = await NightWithAMovieAsync("Soirée horreur");

        var hugo = await JoinAsGuestAsync(night.Slug, "  Hugo ");

        Assert.Equal(HttpStatusCode.OK, (await VoteAsync(hugo.Client, night, hugo.ParticipantId)).StatusCode);
        Assert.Equal(1, await UpVotesAsync(night.Host, night));
        var detail = await DetailAsync(night.Host, night.Slug);
        Assert.True(ParticipantNamed(detail, "Hugo").GetProperty("isGuest").GetBoolean());
        Assert.False(ParticipantNamed(detail, "Léa").GetProperty("isGuest").GetBoolean());
        Assert.False(string.IsNullOrWhiteSpace(hugo.ReturnToken));
    }

    [Fact]
    public async Task ASignedInCallerCannotOpenAGuestPlace_AndKeepsTheirSession()
    {
        var night = await NightWithAMovieAsync("Déjà connecté");
        var member = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Inès");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");

        var asMember = await GuestJoinAsync(member, night.Slug, "Inès");
        var asGuest = await GuestJoinAsync(hugo.Client, night.Slug, "Hugo bis");

        foreach (var refused in new[] { asMember, asGuest })
        {
            Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode);
            var body = await refused.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(ErrorCodes.AlreadySignedIn, body.GetProperty("reason").GetString());
            Assert.False(refused.Headers.Contains("Set-Cookie"));
        }
        Assert.False((await MeAsync(member)).GetProperty("isGuest").GetBoolean());
        Assert.DoesNotContain(
            (await DetailAsync(night.Host, night.Slug)).GetProperty("participants").EnumerateArray(),
            p => p.GetProperty("pseudo").GetString() is "Inès" or "Hugo bis");
    }

    [Fact]
    public async Task AGuestReadsTheirOwnProfileAsAGuest()
    {
        var night = await NightWithAMovieAsync("Profil invité");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");

        var me = await MeAsync(hugo.Client);

        Assert.True(me.GetProperty("isGuest").GetBoolean());
        Assert.Equal("Hugo", me.GetProperty("displayName").GetString());
    }

    [Fact]
    public async Task AGuestCannotUseWhatIsReservedToAccounts()
    {
        var night = await NightWithAMovieAsync("Réservé aux comptes");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");

        var create = await hugo.Client.PostAsJsonAsync("/api/v1/events", new { title = "La mienne", date = TestDates.Upcoming, time = "20:00" });
        var search = await hugo.Client.GetAsync("/api/v1/users/search?q=lea");

        Assert.Equal(HttpStatusCode.Forbidden, create.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, search.StatusCode);
    }

    [Fact]
    public async Task TheReturnLinkGivesTheSamePlaceInAnotherBrowser()
    {
        var night = await NightWithAMovieAsync("Changer de navigateur");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");
        var safari = _factory.CreateClient();

        var resume = await safari.PostAsJsonAsync("/api/v1/auth/guest/resume", new { token = hugo.ReturnToken });
        IntegrationTestAuth.ApplySessionCookie(safari, resume);

        Assert.Equal(HttpStatusCode.OK, resume.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await VoteAsync(safari, night, hugo.ParticipantId)).StatusCode);
        Assert.Equal("Hugo", (await MeAsync(safari)).GetProperty("displayName").GetString());
        Assert.Single((await DetailAsync(night.Host, night.Slug)).GetProperty("participants").EnumerateArray(),
            p => p.GetProperty("pseudo").GetString()!.StartsWith("Hugo", StringComparison.Ordinal));
    }

    [Fact]
    public async Task AReturnLinkOpenedWhileSignedInToAnAccountKeepsTheAccount()
    {
        var night = await NightWithAMovieAsync("Lien ouvert connecté");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");
        var member = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Inès");

        var resume = await member.PostAsJsonAsync("/api/v1/auth/guest/resume", new { token = hugo.ReturnToken });

        Assert.Equal(HttpStatusCode.Conflict, resume.StatusCode);
        var body = await resume.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(ErrorCodes.AlreadySignedIn, body.GetProperty("reason").GetString());
        Assert.Equal("Inès", (await MeAsync(member)).GetProperty("displayName").GetString());
    }

    [Fact]
    public async Task AnUnknownReturnLinkIsRefused()
    {
        var resume = await _factory.CreateClient().PostAsJsonAsync("/api/v1/auth/guest/resume", new { token = "not-a-real-link" });

        Assert.Equal(HttpStatusCode.BadRequest, resume.StatusCode);
        var body = await resume.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(ErrorCodes.GuestLinkInvalid, body.GetProperty("reason").GetString());
    }

    [Fact]
    public async Task CreatingAnAccountAsAGuestKeepsThePlaceAndTheVotes()
    {
        var night = await NightWithAMovieAsync("Garder sa place");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");
        (await VoteAsync(hugo.Client, night, hugo.ParticipantId)).EnsureSuccessStatusCode();

        await RegisterAsync(hugo.Client, "Hugo");

        Assert.False((await MeAsync(hugo.Client)).GetProperty("isGuest").GetBoolean());
        var detail = await DetailAsync(hugo.Client, night.Slug);
        var participant = ParticipantNamed(detail, "Hugo");
        Assert.Equal(hugo.ParticipantId, participant.GetProperty("_id").GetString());
        Assert.False(participant.GetProperty("isGuest").GetBoolean());
        Assert.Equal(1, await UpVotesAsync(night.Host, night));
        var oldLink = await _factory.CreateClient().PostAsJsonAsync("/api/v1/auth/guest/resume", new { token = hugo.ReturnToken });
        Assert.Equal(HttpStatusCode.BadRequest, oldLink.StatusCode);
    }

    [Fact]
    public async Task SigningInToAnAccountAlreadyInTheNightDropsTheGuestPlace()
    {
        var night = await NightWithAMovieAsync("Déjà dedans");
        var email = $"u{Guid.NewGuid():N}@test.local";
        var member = _factory.CreateClient();
        IntegrationTestAuth.ApplySessionCookie(member, (await member.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "Inès" })).EnsureSuccessStatusCode());
        (await member.PostAsJsonAsync($"/api/v1/events/{night.Slug}/join", new { pseudo = "Inès" })).EnsureSuccessStatusCode();
        var guest = await JoinAsGuestAsync(night.Slug, "Inès invitée");
        (await VoteAsync(guest.Client, night, guest.ParticipantId)).EnsureSuccessStatusCode();

        var login = await guest.Client.PostAsJsonAsync("/api/v1/auth/login", new { email, password = "abcd1234" });
        login.EnsureSuccessStatusCode();

        var participants = (await DetailAsync(night.Host, night.Slug)).GetProperty("participants").EnumerateArray()
            .Select(p => p.GetProperty("pseudo").GetString()).ToList();
        Assert.Equal(["Inès", "Léa"], participants.Order(StringComparer.Ordinal));
        Assert.Equal(0, await UpVotesAsync(night.Host, night));
    }

    [Fact]
    public async Task SigningInToAnotherAccountBringsTheGuestNightAlong()
    {
        var night = await NightWithAMovieAsync("Rapatrier");
        var email = $"u{Guid.NewGuid():N}@test.local";
        (await _factory.CreateClient().PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "Sarah" })).EnsureSuccessStatusCode();
        var guest = await JoinAsGuestAsync(night.Slug, "Sarah");

        var login = await guest.Client.PostAsJsonAsync("/api/v1/auth/login", new { email, password = "abcd1234" });
        login.EnsureSuccessStatusCode();
        IntegrationTestAuth.ApplySessionCookie(guest.Client, login);

        var detail = await DetailAsync(guest.Client, night.Slug);
        Assert.Equal(guest.ParticipantId, detail.GetProperty("myParticipant").GetProperty("_id").GetString());
        Assert.False(ParticipantNamed(detail, "Sarah").GetProperty("isGuest").GetBoolean());
    }

    [Fact]
    public async Task AGuestDoesNotShowUpInMemberSearch()
    {
        var marker = $"Zorg{Guid.NewGuid():N}"[..12];
        var night = await NightWithAMovieAsync("Recherche");
        await JoinAsGuestAsync(night.Slug, marker);

        var search = JsonElement.Parse(await night.Host.GetStringAsync($"/api/v1/users/search?q={marker}"));

        Assert.Empty(search.GetProperty("items").EnumerateArray());
    }

    [Fact]
    public async Task AGuestCannotJoinAFullNight_AndNoAccountIsLeftBehind()
    {
        var night = await NightWithAMovieAsync("Complet");
        (await night.Host.PatchAsJsonAsync($"/api/v1/events/{night.Slug}/config", new { maxParticipants = 1 })).EnsureSuccessStatusCode();

        var join = await GuestJoinAsync(_factory.CreateClient(), night.Slug, "Hugo");

        Assert.Equal(HttpStatusCode.Conflict, join.StatusCode);
        Assert.False(join.Headers.TryGetValues("Set-Cookie", out var cookies)
            && cookies.Any(c => c.StartsWith(Infrastructure.Web.AuthConstants.CookieName + "=", StringComparison.Ordinal)));
    }

    [Fact]
    public async Task CreatingAnAccountAsAGuest_StaysSignedInOnceTheSessionCacheIsEmpty()
    {
        var night = await NightWithAMovieAsync("Rester connecté");
        var hugo = await JoinAsGuestAsync(night.Slug, "Hugo");
        (await RegisterAsync(hugo.Client, "Hugo")).EnsureSuccessStatusCode();

        ((MemoryCache)_factory.Services.GetRequiredService<IMemoryCache>()).Compact(1.0);

        Assert.False((await MeAsync(hugo.Client)).GetProperty("isGuest").GetBoolean());
    }
}
