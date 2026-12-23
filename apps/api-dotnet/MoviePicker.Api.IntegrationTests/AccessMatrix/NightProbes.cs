using System.Globalization;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Tests.Builders;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class NightProbes
{
    private const string Night = "/api/v1/events/{slug}";
    private const string Film = Night + "/movies/{movieId}";
    private const string Seat = "participantId";
    private const string Proposal = "movieId";
    private const string SeatQuery = "?participantId={participantId}";
    private const string Theirs = " (pour soi)";
    private const string Someone = " (pour un autre)";

    private static readonly AccessProbe Final = new() { SpendsTheScene = true };

    private static readonly string[] Seated =
    [
        AccessActors.CoHost,
        AccessActors.Participant,
        AccessActors.GuestParticipant,
        AccessActors.OtherParticipant,
        AccessActors.OtherCoHost
    ];

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        ["POST /api/v1/events"] = new() { Body = (_, _) => new { title = "Soirée neuve", date = TestDates.Upcoming, time = "20:00" } },
        ["GET " + Night + "/watchers"] = new() { Query = "?title=movie:603" },
        ["PATCH " + Night + "/config (réglages)"] = new() { Body = (_, _) => new { title = "Soirée renommée" } },
        ["PATCH " + Night + "/config (groupe de la soirée)"] = new() { Body = (_, _) => new { clearGroup = true } },
        ["POST " + Night + "/guest-join"] = new() { Body = (_, _) => new { pseudo = "Nouvelle tête" } },
        ["POST " + Night + "/join"] = new() { Body = (_, _) => new { pseudo = "Nouvelle tête" } },
        ["POST " + Night + "/wheel/announce"] = new() { Arrange = PickTheWinnerAsync },
        ["POST " + Night + "/winner"] = new() { SpendsTheScene = true, Body = (scene, _) => new { movieId = scene[Proposal] } },
        ["DELETE " + Night + "/winners/{movieId}"] = new() { SpendsTheScene = true, Arrange = PickTheWinnerAsync },
        ["DELETE " + Night + "/wheel"] = new() { SpendsTheScene = true, Arrange = PickTheWinnerAsync },
        ["DELETE " + Night + "/participants/{participantId}" + Theirs] = new() { OnTheirOwn = true },
        ["DELETE " + Night + "/participants/{participantId} (un co-hôte)"] = new() { SpendsTheScene = true, Arrange = AimAtACoHostAsync },
        ["DELETE " + Night + "/removed-people/{userId}"] = new() { SpendsTheScene = true, Arrange = RemoveSomeoneAsync },
        ["DELETE " + Night + "/co-hosts/{participantId}"] = new() { SpendsTheScene = true, Arrange = AimAtACoHostAsync },
        ["POST " + Night + "/invitations"] = new()
        {
            SpendsTheScene = true,
            Arrange = FollowSomeoneAsync,
            Body = (scene, _) => new { targetUserId = scene["userId"] }
        },
        ["POST " + Night + "/wheel"] = Final,
        ["POST " + Night + "/close"] = Final,
        ["DELETE " + Night] = Final,
        ["DELETE " + Night + "/participants/{participantId} (un participant)"] = Final,
        ["PUT " + Night + "/presence"] = new() { Body = (_, _) => new { proposing = true } },
        ["POST " + Night + "/movies" + Theirs] = new() { SpendsTheScene = true, Body = (scene, actor) => NewFilm(scene.OwnOrShared(Seat, actor)) },
        ["POST " + Night + "/movies" + Someone] = new() { Body = (scene, _) => NewFilm(scene[Seat]) },
        ["DELETE " + Film + " (son film)"] = Owned(),
        ["DELETE " + Film + " (le film d'un autre)"] = Owned() with { OnTheirOwn = false, SpendsTheScene = true },
        ["PUT " + Film + "/note (son film)"] = Owned(seat => new { participantId = seat, pitchNote = "À voir" }),
        ["PUT " + Film + "/note (le film d'un autre)"] = Owned(seat => new { participantId = seat, pitchNote = "À voir" }) with { OnTheirOwn = false },
        ["DELETE " + Film + "/note (son film)"] = Owned(),
        ["DELETE " + Film + "/note (le film d'un autre)"] = Owned() with { OnTheirOwn = false, SpendsTheScene = true },
        ["PUT " + Film + "/wheel-exclusion"] = new() { Body = (_, _) => new { excluded = true } },
        ["POST " + Film + "/vote" + Theirs] = InTheirName(seat => new { participantId = seat, value = 1 }),
        ["POST " + Film + "/vote" + Someone] = InSomeonesName(seat => new { participantId = seat, value = 1 }),
        ["DELETE " + Film + "/vote" + Theirs] = InTheirName(ParticipantOnly) with { Query = SeatQuery, OnTheirOwn = true },
        ["DELETE " + Film + "/vote" + Someone] = InSomeonesName(ParticipantOnly) with { Query = SeatQuery },
        ["POST " + Film + "/seen" + Theirs] = InTheirName(ParticipantOnly),
        ["POST " + Film + "/seen" + Someone] = InSomeonesName(ParticipantOnly),
        ["DELETE " + Film + "/seen" + Theirs] = InTheirName(ParticipantOnly) with { Arrange = scene => EveryoneAsync(scene, "seen", ParticipantOnly) },
        ["DELETE " + Film + "/seen" + Someone] = InSomeonesName(ParticipantOnly) with { Arrange = scene => EveryoneAsync(scene, "seen", ParticipantOnly) },
        ["PUT " + Film + "/reactions" + Theirs] = InTheirName(Reaction),
        ["PUT " + Film + "/reactions" + Someone] = InSomeonesName(Reaction),
        ["DELETE " + Film + "/reactions" + Theirs] = InTheirName(Reaction),
        ["DELETE " + Film + "/reactions" + Someone] = InSomeonesName(Reaction),
        ["PUT " + Film + "/rating" + Theirs] = InTheirName(Rating) with { Arrange = StartTheNightAsync },
        ["PUT " + Film + "/rating" + Someone] = InSomeonesName(Rating) with { Arrange = StartTheNightAsync },
        ["DELETE " + Film + "/rating" + Theirs] = InTheirName(ParticipantOnly) with { Arrange = RateTheWinnerAsync },
        ["DELETE " + Film + "/rating" + Someone] = InSomeonesName(ParticipantOnly) with { Arrange = RateTheWinnerAsync }
    });

    private static object NewFilm(string seat) => new { tmdbId = 27205, title = "Inception", year = "2010", participantId = seat };

    private static object ParticipantOnly(string seat) => new { participantId = seat };

    private static object Reaction(string seat) => new { participantId = seat, reaction = "love" };

    private static object Rating(string seat) => new { participantId = seat, value = 8 };

    private static AccessProbe Owned(Func<string, object>? body = null) => new()
    {
        OnTheirOwn = true,
        Body = (scene, actor) => (body ?? ParticipantOnly)(scene.OwnOrShared(Seat, actor))
    };

    private static AccessProbe InTheirName(Func<string, object> body) => new()
    {
        Body = (scene, actor) => body(scene.OwnOrShared(Seat, actor))
    };

    private static AccessProbe InSomeonesName(Func<string, object> body) => new()
    {
        Body = (scene, _) => body(scene[Seat])
    };

    public static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = new AccessScene(world);
        var host = await world.ActorAsync(AccessActors.Host);
        var night = await AccessWorld.BodyOf(await host.Client.PostAsJsonAsync(
            "/api/v1/events",
            new { title = "Soirée surveillée", date = TestDates.Upcoming, time = "20:00" }));
        scene["slug"] = night.GetProperty("slug").GetString()!;
        scene["eventId"] = night.GetProperty("_id").GetString()!;
        scene.SetOwn(Seat, host.Name, night.GetProperty("creatorParticipant").GetProperty("_id").GetString()!);
        foreach (var name in Seated)
            await JoinAsync(scene, await world.ActorAsync(name));

        foreach (var name in new[] { AccessActors.CoHost, AccessActors.OtherCoHost })
            await AccessWorld.BodyOf(await host.Client.PutAsync($"/api/v1/events/{scene["slug"]}/co-hosts/{scene.Own(Seat, name)}", null));

        var tmdbId = 600;
        foreach (var name in Seated.Prepend(host.Name))
            await ProposeAsync(scene, await world.ActorAsync(name), ++tmdbId);

        scene[Seat] = scene.Own(Seat, AccessActors.OtherParticipant);
        scene[Proposal] = scene.Own(Proposal, AccessActors.OtherParticipant);
        return scene;
    }

    private static async Task JoinAsync(AccessScene scene, AccessActor actor)
    {
        var joined = await AccessWorld.BodyOf(await actor.Client.PostAsJsonAsync(
            $"/api/v1/events/{scene["slug"]}/join", new { pseudo = actor.Name }));
        scene.SetOwn(Seat, actor.Name, joined.GetProperty("participant").GetProperty("_id").GetString()!);
    }

    private static async Task ProposeAsync(AccessScene scene, AccessActor actor, int tmdbId)
    {
        var film = await AccessWorld.BodyOf(await actor.Client.PostAsJsonAsync(
            $"/api/v1/events/{scene["slug"]}/movies",
            new { tmdbId, title = $"Film {tmdbId}", year = "1999", participantId = scene.Own(Seat, actor.Name) }));
        scene.SetOwn(Proposal, actor.Name, film.GetProperty("_id").GetString()!);
    }

    public static async Task PickTheWinnerAsync(AccessScene scene)
    {
        var host = await scene.ActorAsync(AccessActors.Host);
        await AccessWorld.BodyOf(await host.Client.PostAsJsonAsync(
            $"/api/v1/events/{scene["slug"]}/winner", new { movieId = scene[Proposal] }));
    }

    private static async Task StartTheNightAsync(AccessScene scene)
    {
        await PickTheWinnerAsync(scene);
        using var scope = scene.World.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IEventRepository>();
        var startedAt = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow.AddMinutes(-30), EventSchedule.ParisTimeZone);
        await events.UpdateAsync((await events.GetBySlugAsync(scene["slug"]))! with
        {
            Date = startedAt.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            Time = startedAt.ToString("HH:mm", CultureInfo.InvariantCulture)
        });
    }

    private static async Task RateTheWinnerAsync(AccessScene scene)
    {
        await StartTheNightAsync(scene);
        await EveryoneAsync(scene, "rating", Rating);
    }

    private static async Task EveryoneAsync(AccessScene scene, string action, Func<string, object> body)
    {
        foreach (var name in Seated.Append(AccessActors.Host))
        {
            var actor = await scene.ActorAsync(name);
            var path = $"/api/v1/events/{scene["slug"]}/movies/{scene[Proposal]}/{action}";
            var content = JsonContent.Create(body(scene.Own(Seat, name)));
            await AccessWorld.BodyOf(action == "rating"
                ? await actor.Client.PutAsync(path, content)
                : await actor.Client.PostAsync(path, content));
        }
    }

    private static Task AimAtACoHostAsync(AccessScene scene)
    {
        scene[Seat] = scene.Own(Seat, AccessActors.OtherCoHost);
        return Task.CompletedTask;
    }

    private static async Task RemoveSomeoneAsync(AccessScene scene)
    {
        var host = await scene.ActorAsync(AccessActors.Host);
        await AccessWorld.BodyOf(await host.Client.DeleteAsync($"/api/v1/events/{scene["slug"]}/participants/{scene[Seat]}"));
        scene["userId"] = (await scene.ActorAsync(AccessActors.OtherParticipant)).UserId;
    }

    private static async Task FollowSomeoneAsync(AccessScene scene)
    {
        var target = await scene.World.NewActorAsync(AccessActors.Member);
        scene["userId"] = target.UserId;
        foreach (var name in new[] { AccessActors.Host, AccessActors.CoHost })
        {
            var actor = await scene.ActorAsync(name);
            await AccessWorld.BodyOf(await actor.Client.PostAsync($"/api/v1/users/{target.Handle}/follow", null));
        }
    }
}
