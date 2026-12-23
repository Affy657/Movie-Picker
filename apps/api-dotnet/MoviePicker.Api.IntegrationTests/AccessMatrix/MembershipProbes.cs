using System.Net.Http.Json;
using MoviePicker.Api.Tests.Builders;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class Membership
{
    public static async Task<AccessScene> OpenAsync(AccessWorld world, string root, string name)
    {
        var scene = new AccessScene(world);
        var creator = await world.ActorAsync(AccessActors.Creator);
        var insider = await world.ActorAsync(AccessActors.Insider);
        var other = await world.ActorAsync(AccessActors.OtherParticipant);
        var invitee = await world.ActorAsync(AccessActors.Invitee);
        var created = await AccessWorld.BodyOf(await creator.Client.PostAsJsonAsync(root, new { name = $"{name} {Guid.NewGuid():N}"[..30] }));
        var id = created.GetProperty("id").GetString()!;
        scene["id"] = id;
        scene.CleanUpAsync = async () => await creator.Client.DeleteAsync($"{root}/{id}");

        foreach (var invited in new[] { insider, other, invitee })
            await InviteAsync(scene, root, creator, invited);
        foreach (var joining in new[] { insider, other })
            await AccessWorld.BodyOf(await joining.Client.PostAsync($"{root}/{id}/invitation/accept", null));

        var link = await AccessWorld.BodyOf(await creator.Client.PostAsync($"{root}/{id}/invite-link", null));
        scene["token"] = link.GetProperty("token").GetString()!;
        scene["userId"] = other.UserId;
        return scene;
    }

    public static async Task InviteAsync(AccessScene scene, string root, AccessActor creator, AccessActor invited)
    {
        await AccessWorld.BodyOf(await creator.Client.PostAsync($"/api/v1/users/{invited.Handle}/follow", null));
        await AccessWorld.BodyOf(await creator.Client.PostAsJsonAsync($"{root}/{scene["id"]}/invitations", new { userId = invited.UserId }));
    }

    public static async Task FollowSomeoneAsync(AccessScene scene)
    {
        var creator = await scene.ActorAsync(AccessActors.Creator);
        var target = await scene.World.NewActorAsync(AccessActors.Member);
        await AccessWorld.BodyOf(await creator.Client.PostAsync($"/api/v1/users/{target.Handle}/follow", null));
        scene["userId"] = target.UserId;
    }

    public static async Task AimAtTheInviteeAsync(AccessScene scene) =>
        scene["userId"] = (await scene.ActorAsync(AccessActors.Invitee)).UserId;

    public static object Film(int tmdbId) => new { tmdbId, title = $"Film {tmdbId}", year = "1999" };

    public static IEnumerable<KeyValuePair<string, AccessProbe>> SharedProbes(string root) =>
        new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
        {
            [$"POST {root}"] = new() { Body = (_, _) => new { name = $"Neuf {Guid.NewGuid():N}"[..20] } },
            [$"PATCH {root}/{{id}}"] = new() { Body = (_, _) => new { name = $"Renommé {Guid.NewGuid():N}"[..20] } },
            [$"DELETE {root}/{{id}}"] = new() { SpendsTheScene = true },
            [$"DELETE {root}/{{id}}/members/{{userId}}"] = new() { SpendsTheScene = true },
            [$"POST {root}/{{id}}/invitations"] = new()
            {
                SpendsTheScene = true,
                Arrange = FollowSomeoneAsync,
                Body = (scene, _) => new { userId = scene["userId"] }
            },
            [$"DELETE {root}/{{id}}/invitations/{{userId}}"] = new() { SpendsTheScene = true, Arrange = AimAtTheInviteeAsync }
        };
}

internal static class ListProbes
{
    private const string Root = "/api/v1/lists";

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(
        Membership.SharedProbes(Root),
        StringComparer.Ordinal)
    {
        [$"POST {Root}/{{id}}/items"] = new() { Body = (_, _) => Membership.Film(27205) }
    });

    private static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = await Membership.OpenAsync(world, Root, "Liste");
        var insider = await world.ActorAsync(AccessActors.OtherParticipant);
        await AccessWorld.BodyOf(await insider.Client.PostAsJsonAsync($"{Root}/{scene["id"]}/items", Membership.Film(603)));
        scene["tmdbId"] = "603";
        return scene;
    }
}

internal static class GroupProbes
{
    private const string Root = "/api/v1/groups";
    private const string Poll = Root + "/{id}/availability-poll";

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(
        Membership.SharedProbes(Root),
        StringComparer.Ordinal)
    {
        [$"POST {Root}/{{id}}/watchlist/items"] = new() { Body = (_, _) => Membership.Film(27205) },
        [$"DELETE {Root}/{{id}}/watchlist/items/{{tmdbId}} (son film)"] = new() { SpendsTheScene = true, ArrangeActor = AddTheirFilmAsync, OnTheirOwn = true },
        [$"PATCH {Poll}/{{pollId}} (son sondage)"] = new() { SpendsTheScene = true, ArrangeActor = OpenTheirPollAsync, Body = (_, _) => new { title = "Soirée Ghibli" } },
        [$"PATCH {Poll}/{{pollId}} (le sondage d'un autre)"] = new() { SpendsTheScene = true, Arrange = OpenSomeonesPollAsync, Body = (_, _) => new { title = "Soirée Ghibli" } },
        [$"PATCH {Poll}/{{pollId}} (le sondage d'un membre parti)"] = new() { SpendsTheScene = true, Arrange = LeaveAPollBehindAsync, Body = (_, _) => new { title = "Soirée Ghibli" } },
        [$"DELETE {Poll}/{{pollId}} (le sondage d'un membre parti)"] = new() { SpendsTheScene = true, Arrange = LeaveAPollBehindAsync },
        [$"POST {Poll}"] = new() { SpendsTheScene = true, Body = (_, _) => NewPoll() },
        [$"DELETE {Poll}/{{pollId}} (son sondage)"] = new() { SpendsTheScene = true, ArrangeActor = OpenTheirPollAsync },
        [$"DELETE {Poll}/{{pollId}} (le sondage d'un autre)"] = new() { SpendsTheScene = true, Arrange = OpenSomeonesPollAsync },
        [$"PUT {Poll}/{{pollId}}/answers/{{slotId}}"] = new() { Arrange = OpenSomeonesPollAsync, Body = (_, _) => new { choice = "maybe" } },
        [$"DELETE {Poll}/{{pollId}}/answers/{{slotId}}"] = new() { Arrange = OpenSomeonesPollAsync }
    });

    private static object NewPoll() => new
    {
        slots = new[]
        {
            new { date = TestDates.Upcoming, time = "21:00" },
            new { date = TestDates.UpcomingPlusDays(1), time = "21:00" }
        }
    };

    public static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = await Membership.OpenAsync(world, Root, "Groupe");
        var other = await world.ActorAsync(AccessActors.OtherParticipant);
        await AccessWorld.BodyOf(await other.Client.PostAsJsonAsync($"{Root}/{scene["id"]}/watchlist/items", Membership.Film(603)));
        scene["tmdbId"] = "603";
        scene["year"] = "2025";
        return scene;
    }

    private static bool BelongsToTheGroup(AccessActor actor) => actor.Name is AccessActors.Insider or AccessActors.Creator;

    private static async Task AddTheirFilmAsync(AccessScene scene, AccessActor actor)
    {
        if (!BelongsToTheGroup(actor))
            return;
        await AccessWorld.BodyOf(await actor.Client.PostAsJsonAsync($"{Root}/{scene["id"]}/watchlist/items", Membership.Film(604)));
        scene.SetOwn("tmdbId", actor.Name, "604");
    }

    private static async Task OpenTheirPollAsync(AccessScene scene, AccessActor actor) =>
        await OpenPollAsync(scene, BelongsToTheGroup(actor) ? actor : await scene.ActorAsync(AccessActors.OtherParticipant));

    private static async Task OpenSomeonesPollAsync(AccessScene scene) =>
        await OpenPollAsync(scene, await scene.ActorAsync(AccessActors.OtherParticipant));

    private static async Task LeaveAPollBehindAsync(AccessScene scene)
    {
        await OpenSomeonesPollAsync(scene);
        var author = await scene.ActorAsync(AccessActors.OtherParticipant);
        await AccessWorld.BodyOf(await author.Client.PostAsync($"{Root}/{scene["id"]}/leave", null));
    }

    private static async Task OpenPollAsync(AccessScene scene, AccessActor author)
    {
        if (scene.Has("pollId"))
            return;
        var poll = await AccessWorld.BodyOf(await author.Client.PostAsJsonAsync($"{Root}/{scene["id"]}/availability-poll", NewPoll()));
        scene["pollId"] = poll.GetProperty("id").GetString()!;
        scene["slotId"] = poll.GetProperty("slots")[0].GetProperty("id").GetString()!;
    }
}
