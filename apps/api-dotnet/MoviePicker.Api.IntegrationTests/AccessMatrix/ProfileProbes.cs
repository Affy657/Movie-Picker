using System.Net.Http.Json;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class ProfileProbes
{
    private const string Profile = "/api/v1/users/{handle}";
    private const string Public = " (profil public)";
    private const string Private = " (profil privé)";
    private const string Suspended = " (membre suspendu)";

    private static readonly string[] Reads =
        ["", "/stats", "/watched-movies", "/proposed-movies", "/watchlist", "/following", "/followers", "/lists", "/lists/{listId}"];

    public static readonly AccessFamily Family = new(OpenAsync, Probes());

    private static Dictionary<string, AccessProbe> Probes()
    {
        var probes = new Dictionary<string, AccessProbe>(StringComparer.Ordinal);
        foreach (var read in Reads)
        {
            probes[$"GET {Profile}{read}{Public}"] = AccessProbe.Plain;
            probes[$"GET {Profile}{read}{Private}"] = new() { Arrange = HideAsync };
            probes[$"GET {Profile}{read}{Suspended}"] = new() { Arrange = SuspendAsync };
        }

        var copy = new AccessProbe { Body = (_, _) => new { name = $"Copie {Guid.NewGuid():N}"[..20] } };
        probes[$"POST {Profile}/lists/{{listId}}/copy{Public}"] = copy;
        probes[$"POST {Profile}/lists/{{listId}}/copy{Private}"] = copy with { Arrange = HideAsync };
        probes[$"GET {Profile}/lists/{{listId}} (liste privée)"] = new() { Arrange = HideTheListAsync };
        probes[$"POST {Profile}/photo-reports"] = new() { Body = (_, _) => new { photo = "avatar" } };
        probes[$"DELETE {Profile}/follow"] = new() { ArrangeActor = FollowAsync };
        return probes;
    }

    private static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = new AccessScene(world);
        var owner = await world.NewActorAsync(AccessActors.Owner);
        scene.Replace(owner);
        await ProfilePhotos.UploadAsync(scene, owner);
        await ShowAsync(owner, true);
        var list = await AccessWorld.BodyOf(await owner.Client.PostAsJsonAsync("/api/v1/lists", new { name = "Halloween", isPublic = true }));
        scene["handle"] = owner.Handle;
        scene["listId"] = list.GetProperty("id").GetString()!;
        return scene;
    }

    private static async Task HideAsync(AccessScene scene) =>
        await ShowAsync(await scene.ActorAsync(AccessActors.Owner), false);

    private static async Task SuspendAsync(AccessScene scene)
    {
        var owner = await scene.ActorAsync(AccessActors.Owner);
        var admin = await scene.ActorAsync(AccessActors.Admin);
        await AccessWorld.BodyOf(await admin.Client.PostAsJsonAsync($"/api/v1/admin/accounts/{owner.UserId}/suspend", new { rule = "spam_or_bot" }));
    }

    private static async Task HideTheListAsync(AccessScene scene)
    {
        var owner = await scene.ActorAsync(AccessActors.Owner);
        await AccessWorld.BodyOf(await owner.Client.PatchAsJsonAsync($"/api/v1/lists/{scene["listId"]}", new { name = "Halloween", isPublic = false }));
    }

    private static async Task ShowAsync(AccessActor owner, bool visible) =>
        await AccessWorld.BodyOf(await owner.Client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new { isProfilePublic = visible, isWatchlistPublic = true, isWatchedPublic = true }));

    private static async Task FollowAsync(AccessScene scene, AccessActor actor)
    {
        if (actor.Name is AccessActors.Member or AccessActors.Admin)
            await AccessWorld.BodyOf(await actor.Client.PostAsync($"/api/v1/users/{scene["handle"]}/follow", null));
    }
}
