using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed partial class AdminEndpointsTests
{
    private const string FailedNotificationsPath = "/api/v1/admin/notifications/failed";

    private async Task<QueuedNotification> FailedNotificationAsync(UserNotification inbox, string eventId, params string[] recipients)
    {
        using var scope = _factory.Services.CreateScope();
        var outbox = scope.ServiceProvider.GetRequiredService<INotificationOutboxRepository>();
        var failedAt = DateTimeOffset.UtcNow.AddMinutes(-5);
        var queued = await outbox.AddAsync(new QueuedNotification
        {
            EventId = eventId,
            RecipientUserIds = recipients,
            Inbox = inbox,
            Push = new PushMessage("Soirée annulée", "Soirée horreur"),
            CreatedAt = failedAt.AddDays(-1),
            AvailableAt = failedAt
        });
        await outbox.PostponeAsync(queued.Id, failedAt, "timeout");
        await outbox.MarkFailedAsync(queued.Id, failedAt, 6);
        return queued;
    }

    private async Task<QueuedNotification?> OutboxEntryAsync(string id)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<INotificationOutboxRepository>().GetAsync(id);
    }

    private static async Task<JsonElement?> ListedNotificationAsync(HttpClient admin, string id)
    {
        using var listed = await ReadJsonAsync(await admin.GetAsync(FailedNotificationsPath));
        foreach (var item in listed.RootElement.GetProperty("items").EnumerateArray())
        {
            if (item.GetProperty("id").GetString() == id)
                return item.Clone();
        }
        return null;
    }

    private static async Task<string?> JournaledReasonAsync(HttpClient admin, string action)
    {
        using var journal = await ReadJsonAsync(await admin.GetAsync(AuditPath + "?limit=100"));
        return journal.RootElement.GetProperty("items").EnumerateArray()
            .First(item => item.GetProperty("action").GetString() == action)
            .GetProperty("reason").GetString();
    }

    private static UserNotification CancelledNight() =>
        new() { Type = UserNotificationType.EventDeleted, EventTitle = "Soirée horreur" };

    [Fact]
    public async Task AFailedNotification_IsListed_ThenResentToItsRecipient()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var (member, memberId) = await RegisterAsync();
        var eventId = Guid.NewGuid().ToString("N")[..24];
        var failed = await FailedNotificationAsync(CancelledNight(), eventId, memberId);

        var listed = (await ListedNotificationAsync(admin, failed.Id))!.Value;
        Assert.Equal(
            ["id", "type", "eventId", "eventSlug", "eventTitle", "groupName", "attempts", "failedAt", "lastError", "recipientsLeft"],
            FieldsOf(listed));
        Assert.Equal(("eventdeleted", "Soirée horreur", 6, "timeout", 1), (
            listed.GetProperty("type").GetString(),
            listed.GetProperty("eventTitle").GetString(),
            listed.GetProperty("attempts").GetInt32(),
            listed.GetProperty("lastError").GetString(),
            listed.GetProperty("recipientsLeft").GetInt32()));

        var resent = await admin.PostAsJsonAsync($"/api/v1/admin/notifications/{failed.Id}/resend", new { });
        var again = await ErrorOf(await admin.PostAsJsonAsync($"/api/v1/admin/notifications/{failed.Id}/resend", new { }));

        Assert.Equal(HttpStatusCode.NoContent, resent.StatusCode);
        Assert.Equal((HttpStatusCode.NotFound, ErrorCodes.FailedNotificationNotFound), (again.Status, again.Reason));
        Assert.Null(await OutboxEntryAsync(failed.Id));
        using var inbox = await ReadJsonAsync(await member.GetAsync("/api/v1/notifications/inbox"));
        Assert.Contains(
            inbox.RootElement.GetProperty("items").EnumerateArray(),
            item => item.GetProperty("type").GetString() == "eventdeleted");
        Assert.Equal(
            $"notification={failed.Id} type=eventdeleted event={eventId}",
            await JournaledReasonAsync(admin, "admin_notification_resent"));
    }

    [Fact]
    public async Task AFailedNotificationOfAGoneNight_IsDroppedOnResend_AndTheDismissalJournaled()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var eventId = Guid.NewGuid().ToString("N")[..24];
        var failed = await FailedNotificationAsync(
            new UserNotification { Type = UserNotificationType.MovieAdded, EventId = eventId, EventTitle = "Soirée horreur" },
            eventId,
            "65f0c0ffee0000000000b001");

        var refused = await ErrorOf(await admin.PostAsJsonAsync($"/api/v1/admin/notifications/{failed.Id}/resend", new { }));

        Assert.Equal((HttpStatusCode.Conflict, ErrorCodes.NotificationEventGone), (refused.Status, refused.Reason));
        Assert.Null(await OutboxEntryAsync(failed.Id));
        Assert.Equal(
            $"notification={failed.Id} type=movieadded event={eventId} cause=event_gone",
            await JournaledReasonAsync(admin, "admin_notification_dismissed"));
    }

    [Fact]
    public async Task AFailedNotification_IsDismissed_AndLeavesTheList()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var failed = await FailedNotificationAsync(CancelledNight(), Guid.NewGuid().ToString("N")[..24], "65f0c0ffee0000000000b002");

        var dismissed = await admin.PostAsJsonAsync($"/api/v1/admin/notifications/{failed.Id}/dismiss", new { note = "soirée passée" });

        Assert.Equal(HttpStatusCode.NoContent, dismissed.StatusCode);
        Assert.Null(await ListedNotificationAsync(admin, failed.Id));
        Assert.Null(await OutboxEntryAsync(failed.Id));
        Assert.EndsWith("note=soirée passée", await JournaledReasonAsync(admin, "admin_notification_dismissed"));
    }
}
