using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class AdminProbes
{
    private const string Console = "/api/v1/admin";
    private const string Rule = "impersonation";

    public static readonly AccessFamily Family = new(AccessFamily.EmptySceneAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        [$"POST {Console}/reports/{{id}}/remove"] = new() { Arrange = ReportAPhotoAsync, Body = (_, _) => new { rule = Rule } },
        [$"POST {Console}/reports/{{id}}/dismiss"] = new() { Arrange = ReportAPhotoAsync },
        [$"POST {Console}/notifications/{{id}}/resend"] = new() { Arrange = FailANotificationAsync },
        [$"POST {Console}/notifications/{{id}}/dismiss"] = new() { Arrange = FailANotificationAsync },
        [$"POST {Console}/accounts/{{id}}/suspend"] = new() { Arrange = AimAtAnAccountAsync, Body = (_, _) => new { rule = "spam_or_bot" } },
        [$"POST {Console}/accounts/{{id}}/reactivate"] = new() { Arrange = SuspendAnAccountAsync }
    });

    private static async Task ReportAPhotoAsync(AccessScene scene)
    {
        var owner = await scene.World.NewActorAsync(AccessActors.Owner);
        var reporter = await scene.ActorAsync(AccessActors.OtherParticipant);
        var admin = await scene.ActorAsync(AccessActors.Admin);
        await ProfilePhotos.UploadAsync(scene, owner);
        await AccessWorld.BodyOf(await reporter.Client.PostAsJsonAsync($"/api/v1/users/{owner.Handle}/photo-reports", new { photo = "avatar" }));
        var reports = await AccessWorld.BodyOf(await admin.Client.GetAsync($"{Console}/reports"));
        scene["id"] = reports.GetProperty("items").EnumerateArray()
            .Single(report => report.GetProperty("ownerId").GetString() == owner.UserId)
            .GetProperty("id").GetString()!;
    }

    private static async Task FailANotificationAsync(AccessScene scene)
    {
        var recipient = await scene.ActorAsync(AccessActors.OtherParticipant);
        using var scope = scene.World.Services.CreateScope();
        var outbox = scope.ServiceProvider.GetRequiredService<INotificationOutboxRepository>();
        var failedAt = DateTimeOffset.UtcNow.AddMinutes(-5);
        var queued = await outbox.AddAsync(new QueuedNotification
        {
            EventId = Guid.NewGuid().ToString("N")[..24],
            RecipientUserIds = [recipient.UserId],
            Inbox = new UserNotification { Type = UserNotificationType.EventDeleted, EventTitle = "Soirée annulée" },
            Push = new PushMessage("Soirée annulée", "Soirée horreur"),
            CreatedAt = failedAt.AddDays(-1),
            AvailableAt = failedAt
        });
        await outbox.PostponeAsync(queued.Id, failedAt, "timeout");
        await outbox.MarkFailedAsync(queued.Id, failedAt, 6);
        scene["id"] = queued.Id;
    }

    private static async Task AimAtAnAccountAsync(AccessScene scene) =>
        scene["id"] = (await scene.World.NewActorAsync(AccessActors.Member)).UserId;

    private static async Task SuspendAnAccountAsync(AccessScene scene)
    {
        await AimAtAnAccountAsync(scene);
        var admin = await scene.ActorAsync(AccessActors.Admin);
        await AccessWorld.BodyOf(await admin.Client.PostAsJsonAsync($"{Console}/accounts/{scene["id"]}/suspend", new { rule = "spam_or_bot" }));
    }
}

internal static class MachineProbes
{
    public static readonly AccessFamily Family = new(AccessFamily.EmptySceneAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        ["POST /api/v1/webhooks/kofi"] = new() { Body = (_, actor) => Donation(actor) },
        ["POST /api/v1/scheduler/letterboxd-import-steps"] = new() { Body = (_, _) => new { importId = Guid.NewGuid().ToString("N")[..24], step = 1 } }
    });

    private static FormUrlEncodedContent Donation(AccessActor actor) => new(new Dictionary<string, string>
    {
        ["data"] = JsonSerializer.Serialize(new
        {
            verification_token = actor.Name == AccessActors.Machine ? AccessWorld.KofiToken : "forged",
            message_id = Guid.NewGuid().ToString("N"),
            type = "Donation"
        })
    });
}

internal static class AssistantProbes
{
    private const string Request = "/api/v1/assistant-authorizations/{requestId}";
    private const string SameBrowser = " (depuis le navigateur qui a demandé)";
    private const string OtherBrowser = " (depuis un autre navigateur)";

    public static readonly AccessFamily Family = new(AccessFamily.EmptySceneAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        ["GET /oauth/authorize"] = new() { Query = "?" + AccessWorld.AssistantAuthorizeQuery },
        ["POST /oauth/token (avec un code valide)"] = new() { SpendsTheScene = true, Arrange = ApproveACodeAsync, Body = (scene, _) => scene.Content! },
        ["POST /oauth/token (sans code valide)"] = new() { Body = (_, _) => Form(("grant_type", "authorization_code"), ("code", "forged")) },
        ["POST /oauth/revoke"] = new() { Body = (_, _) => Form(("token", "forged")) },
        [$"GET {Request}{SameBrowser}"] = new() { ArrangeActor = AskAsync },
        [$"GET {Request}{OtherBrowser}"] = new() { Arrange = SomeoneAsksAsync },
        [$"POST {Request}/approve{SameBrowser}"] = new() { ArrangeActor = AskAsync, Body = (_, _) => new { allowActions = true } },
        [$"POST {Request}/approve{OtherBrowser}"] = new() { Arrange = SomeoneAsksAsync, Body = (_, _) => new { allowActions = true } },
        [$"POST {Request}/deny{SameBrowser}"] = new() { ArrangeActor = AskAsync },
        [$"POST {Request}/deny{OtherBrowser}"] = new() { Arrange = SomeoneAsksAsync },
        ["POST /mcp (lire)"] = new() { Body = (_, _) => Call("list_my_groups", new { }) },
        ["POST /mcp (agir)"] = new() { Body = (_, _) => Call("create_movie_night", new { title = "Soirée dictée", date = "2030-01-01", time = "20:00" }) }
    });

    private static FormUrlEncodedContent Form(params (string Key, string Value)[] fields) =>
        new(fields.Append(("client_id", AccessWorld.AssistantClientId)).Select(field => KeyValuePair.Create(field.Item1, field.Item2)));

    private static StringContent Call(string tool, object arguments) => new(
        JsonSerializer.Serialize(new { jsonrpc = "2.0", id = 1, method = "tools/call", @params = new { name = tool, arguments } }),
        new MediaTypeHeaderValue("application/json"));

    private static async Task ApproveACodeAsync(AccessScene scene)
    {
        var account = await scene.World.NewActorAsync(AccessActors.Member);
        scene.Content = await AccessWorld.ApprovedCodeAsync(account.Client, allowActions: true);
    }

    private static async Task AskAsync(AccessScene scene, AccessActor actor) =>
        scene["requestId"] = await AccessWorld.AskForAssistantAsync(actor.Client);

    private static async Task SomeoneAsksAsync(AccessScene scene) =>
        await AskAsync(scene, await scene.World.NewActorAsync(AccessActors.Member));
}
