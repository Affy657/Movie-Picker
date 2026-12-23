using System.Net.Http.Json;
using System.Text.Json;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class BelongingProbes
{
    private const string Templates = "/api/v1/users/me/event-templates";
    private const string Sessions = "/api/v1/users/me/sessions";
    private const string SavedLists = "/api/v1/saved-lists";
    private const string Passkeys = "/api/v1/auth/me/passkeys";
    private const string Connections = "/api/v1/users/me/assistant-connections";
    private const string Inbox = "/api/v1/notifications/inbox";

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        [$"PUT {Templates}/{{templateId}}"] = new() { Arrange = SaveATemplateAsync, Body = (_, _) => new { name = "Soirée volée" } },
        [$"DELETE {Templates}/{{templateId}}"] = new() { Arrange = SaveATemplateAsync },
        [$"DELETE {Sessions}/{{sessionId}}"] = new() { Arrange = OpenASecondSessionAsync },
        [$"GET {SavedLists}/{{id}}"] = new() { Arrange = SaveAListAsync },
        [$"PATCH {SavedLists}/{{id}}"] = new() { Arrange = SaveAListAsync, Body = (_, _) => new { showsRanksOnCards = true } },
        [$"DELETE {SavedLists}/{{id}}"] = new() { Arrange = SaveAListAsync },
        [$"POST {SavedLists}/{{id}}/copy"] = new() { Arrange = SaveAListAsync, Body = (_, _) => new { name = "Ma saga" } },
        [$"PATCH {Passkeys}/{{passkeyId}}"] = new() { Arrange = EnrolAPasskeyAsync, Body = (_, _) => new { name = "Mon PC" } },
        [$"DELETE {Passkeys}/{{passkeyId}}"] = new() { Arrange = EnrolAPasskeyAsync },
        [$"DELETE {Connections}/{{connectionId}}"] = new() { Arrange = ConnectAnAssistantAsync },
        [$"POST {Inbox}/{{id}}/read"] = new() { Arrange = ReceiveANotificationAsync }
    });

    private static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = new AccessScene(world);
        scene.Replace(await world.NewActorAsync(AccessActors.Owner));
        return scene;
    }

    private static async Task<HttpClient> OwnerOf(AccessScene scene) => (await scene.ActorAsync(AccessActors.Owner)).Client;

    private static async Task<string> FirstIdAsync(HttpClient owner, string path, string id = "id")
    {
        var listed = await AccessWorld.BodyOf(await owner.GetAsync(path));
        var items = listed.ValueKind == JsonValueKind.Array ? listed : listed.GetProperty("items");
        return items[0].GetProperty(id).GetString()!;
    }

    private static async Task SaveATemplateAsync(AccessScene scene)
    {
        var owner = await OwnerOf(scene);
        var saved = await AccessWorld.BodyOf(await owner.PostAsJsonAsync(Templates, new { name = "Soirée horreur" }));
        scene["templateId"] = saved.GetProperty("id").GetString()!;
    }

    private static async Task OpenASecondSessionAsync(AccessScene scene)
    {
        var owner = await scene.ActorAsync(AccessActors.Owner);
        await AccessWorld.BodyOf(await scene.World.NewClient().PostAsJsonAsync(
            "/api/v1/auth/login", new { email = owner.Email, password = AccessWorld.Password }));
        var sessions = await AccessWorld.BodyOf(await owner.Client.GetAsync(Sessions));
        scene["sessionId"] = sessions.GetProperty("items").EnumerateArray()
            .First(session => !session.GetProperty("current").GetBoolean())
            .GetProperty("id").GetString()!;
    }

    private static async Task SaveAListAsync(AccessScene scene)
    {
        var owner = await OwnerOf(scene);
        var saved = await AccessWorld.BodyOf(await owner.PostAsJsonAsync(SavedLists, new { sourceType = "tmdbCollection", sourceId = "1241" }));
        scene["id"] = saved.GetProperty("id").GetString()!;
    }

    private static async Task EnrolAPasskeyAsync(AccessScene scene) =>
        scene["passkeyId"] = await AccessWorld.EnrolPasskeyAsync(await OwnerOf(scene));

    private static async Task ConnectAnAssistantAsync(AccessScene scene)
    {
        var owner = await OwnerOf(scene);
        await AccessWorld.ConnectAssistantAsync(owner, allowActions: true);
        scene["connectionId"] = await FirstIdAsync(owner, Connections);
    }

    private static async Task ReceiveANotificationAsync(AccessScene scene)
    {
        var owner = await scene.ActorAsync(AccessActors.Owner);
        var follower = await scene.ActorAsync(AccessActors.OtherParticipant);
        await AccessWorld.BodyOf(await follower.Client.PostAsync($"/api/v1/users/{owner.Handle}/follow", null));
        scene["id"] = await FirstIdAsync(owner.Client, Inbox);
    }
}
