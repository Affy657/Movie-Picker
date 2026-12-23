using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed partial class AdminEndpointsTests
{
    private const string ReportsPath = "/api/v1/admin/reports";

    private sealed record Member(HttpClient Client, string UserId, string Email, string Handle, string PhotoKey);

    private async Task<Member> MemberWithPhotoAsync()
    {
        var email = $"u{Guid.NewGuid():N}@test.local";
        var (client, userId) = await RegisterAsync(email);
        var upload = await client.PutAsJsonAsync(
            "/api/v1/users/me/avatar-photo",
            new { contentType = "image/png", base64Content = Convert.ToBase64String(ImageHeaders.Png(256, 256)) });
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);
        using var profile = await ReadJsonAsync(upload);
        var avatarId = profile.RootElement.GetProperty("avatarId").GetString()!;
        return new Member(client, userId, email, profile.RootElement.GetProperty("handle").GetString()!, avatarId[(avatarId.IndexOf(':') + 1)..]);
    }

    private static Task<HttpResponseMessage> ReportAsync(HttpClient reporter, Member owner) =>
        reporter.PostAsJsonAsync($"/api/v1/users/{owner.Handle}/photo-reports", new { photo = "avatar" });

    private static async Task<JsonElement?> ListedReportAsync(HttpClient admin, Member owner)
    {
        using var reports = await ReadJsonAsync(await admin.GetAsync(ReportsPath));
        foreach (var item in reports.RootElement.GetProperty("items").EnumerateArray())
        {
            if (item.GetProperty("ownerId").GetString() == owner.UserId)
                return item.Clone();
        }
        return null;
    }

    private static async Task<string> JournaledActionAsync(HttpClient admin, string targetUserId)
    {
        using var journal = await ReadJsonAsync(await admin.GetAsync(AuditPath + "?limit=100"));
        return journal.RootElement.GetProperty("items").EnumerateArray()
            .First(item => item.GetProperty("targetUserId").GetString() == targetUserId)
            .GetProperty("action").GetString()!;
    }

    private Task<HttpResponseMessage> LoginAsync(string email) =>
        _factory.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new LoginRequest { Email = email, Password = Password });

    [Fact]
    public async Task AReportedPhoto_IsListed_ThenRemovedUnderARule_AndItsOwnerAndReporterAreTold()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var owner = await MemberWithPhotoAsync();
        var reporterEmail = $"u{Guid.NewGuid():N}@test.local";
        var (reporter, _) = await RegisterAsync(reporterEmail);
        Assert.Equal(HttpStatusCode.NoContent, (await ReportAsync(reporter, owner)).StatusCode);

        var listed = (await ListedReportAsync(admin, owner))!.Value;
        Assert.Equal(
            ["id", "photo", "ownerId", "ownerHandle", "ownerDisplayName", "imagePath", "reportCount", "firstReportedAt", "lastReportedAt"],
            FieldsOf(listed));
        Assert.Equal(("avatar", owner.Handle, $"/api/v1/avatars/{owner.PhotoKey}", 1), (
            listed.GetProperty("photo").GetString(),
            listed.GetProperty("ownerHandle").GetString(),
            listed.GetProperty("imagePath").GetString(),
            listed.GetProperty("reportCount").GetInt32()));
        var reportId = listed.GetProperty("id").GetString()!;

        var removed = await admin.PostAsJsonAsync($"{ReportsPath}/{reportId}/remove", new { rule = "impersonation", note = "a film still" });
        var again = await ErrorOf(await admin.PostAsJsonAsync($"{ReportsPath}/{reportId}/remove", new { rule = "impersonation" }));

        Assert.Equal(HttpStatusCode.NoContent, removed.StatusCode);
        Assert.Equal((HttpStatusCode.Conflict, ErrorCodes.PhotoReportDecided), (again.Status, again.Reason));
        Assert.Equal(HttpStatusCode.NotFound, (await _factory.CreateClient().GetAsync($"/api/v1/avatars/{owner.PhotoKey}")).StatusCode);
        Assert.Null(await ListedReportAsync(admin, owner));
        Assert.Equal("admin_photo_removed", await JournaledActionAsync(admin, owner.UserId));
        Assert.Contains(_emails.SentMessages, sent => sent.ToEmail == owner.Email && sent.Tag == ModerationNotices.PhotoRemovedTag);
        Assert.Contains(_emails.SentMessages, sent => sent.ToEmail == reporterEmail && sent.Tag == ModerationNotices.ReportHandledTag);
    }

    [Fact]
    public async Task AReportedPhotoKeptOnline_StaysShown_AndOnlyItsReporterIsTold()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var owner = await MemberWithPhotoAsync();
        var reporterEmail = $"u{Guid.NewGuid():N}@test.local";
        var (reporter, _) = await RegisterAsync(reporterEmail);
        await ReportAsync(reporter, owner);
        var reportId = (await ListedReportAsync(admin, owner))!.Value.GetProperty("id").GetString();

        var dismissed = await admin.PostAsJsonAsync($"{ReportsPath}/{reportId}/dismiss", new { });

        Assert.Equal(HttpStatusCode.NoContent, dismissed.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _factory.CreateClient().GetAsync($"/api/v1/avatars/{owner.PhotoKey}")).StatusCode);
        Assert.Equal("admin_photo_dismissed", await JournaledActionAsync(admin, owner.UserId));
        Assert.Contains(_emails.SentMessages, sent => sent.ToEmail == reporterEmail && sent.Tag == ModerationNotices.ReportHandledTag);
        Assert.DoesNotContain(_emails.SentMessages, sent => sent.ToEmail == owner.Email && sent.Tag!.StartsWith("moderation-", StringComparison.Ordinal));
    }

    [Fact]
    public async Task ARemovalOfAPhotoReplacedSinceTheReport_IsAConflict()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var owner = await MemberWithPhotoAsync();
        var (reporter, _) = await RegisterAsync();
        await ReportAsync(reporter, owner);
        var reportId = (await ListedReportAsync(admin, owner))!.Value.GetProperty("id").GetString();
        var replaced = await owner.Client.PutAsJsonAsync(
            "/api/v1/users/me/avatar-photo",
            new { contentType = "image/png", base64Content = Convert.ToBase64String(ImageHeaders.Png(200, 200)) });
        Assert.Equal(HttpStatusCode.OK, replaced.StatusCode);

        var response = await admin.PostAsJsonAsync($"{ReportsPath}/{reportId}/remove", new { rule = "illegal" });
        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        var refused = await ErrorOf(response);

        Assert.Equal((HttpStatusCode.Conflict, ErrorCodes.ReportedPhotoChanged), (refused.Status, refused.Reason));
    }

    [Fact]
    public async Task ASuspendedAccount_LosesItsSessions_CannotSignInAgain_ThenSignsInOnceReactivated()
    {
        var (admin, _) = await AdminWithPasskeyAsync();
        var member = await MemberWithPhotoAsync();

        var suspended = await admin.PostAsJsonAsync($"/api/v1/admin/accounts/{member.UserId}/suspend", new { rule = "spam_or_bot" });
        var twice = await ErrorOf(await admin.PostAsJsonAsync($"/api/v1/admin/accounts/{member.UserId}/suspend", new { rule = "spam_or_bot" }));
        var signIn = await ErrorOf(await LoginAsync(member.Email));

        Assert.Equal(HttpStatusCode.NoContent, suspended.StatusCode);
        Assert.Equal((HttpStatusCode.Conflict, ErrorCodes.AccountAlreadySuspended), (twice.Status, twice.Reason));
        Assert.Equal(HttpStatusCode.Unauthorized, (await member.Client.GetAsync(MePath)).StatusCode);
        Assert.Equal((HttpStatusCode.Forbidden, ErrorCodes.AccountSuspended), (signIn.Status, signIn.Reason));
        Assert.Equal(HttpStatusCode.NotFound, (await _factory.CreateClient().GetAsync($"/api/v1/users/{member.Handle}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/v1/users/{member.Handle}")).StatusCode);
        using (var search = await ReadJsonAsync(await SearchAsync(admin, new { q = member.Handle })))
        {
            var row = search.RootElement.GetProperty("items").EnumerateArray().Single();
            Assert.NotEqual(JsonValueKind.Null, row.GetProperty("suspendedAt").ValueKind);
        }
        Assert.Contains(_emails.SentMessages, sent => sent.ToEmail == member.Email && sent.Subject == ServerCopy.ModerationEmail.SuspendedSubject);

        var reactivated = await admin.PostAsJsonAsync($"/api/v1/admin/accounts/{member.UserId}/reactivate", new { });

        Assert.Equal(HttpStatusCode.NoContent, reactivated.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await LoginAsync(member.Email)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await _factory.CreateClient().GetAsync($"/api/v1/users/{member.Handle}")).StatusCode);
        Assert.Equal("admin_account_reactivated", await JournaledActionAsync(admin, member.UserId));
    }

    [Fact]
    public async Task AnAdministrator_CannotSuspendTheirOwnAccount()
    {
        var (admin, adminId) = await AdminWithPasskeyAsync();

        var refused = await ErrorOf(await admin.PostAsJsonAsync($"/api/v1/admin/accounts/{adminId}/suspend", new { rule = "illegal" }));

        Assert.Equal((HttpStatusCode.Forbidden, ErrorCodes.CannotSuspendSelf), (refused.Status, refused.Reason));
    }

    [Theory]
    [InlineData("/api/v1/admin/accounts/not-an-id/suspend")]
    [InlineData("/api/v1/admin/reports/not-an-id/remove")]
    public async Task AModerationRouteWithoutAnIdentifier_IsNotFound(string path)
    {
        var (admin, _) = await AdminWithPasskeyAsync();

        var response = await admin.PostAsJsonAsync(path, new { rule = "illegal" });

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task ARuleOutsideThePhotoRules_IsRefused()
    {
        var (admin, _) = await AdminWithPasskeyAsync();

        var refused = await ErrorOf(await admin.PostAsJsonAsync($"{ReportsPath}/65f0c0ffee0000000000b001/remove", new { rule = "spam_or_bot" }));

        Assert.Equal((HttpStatusCode.BadRequest, ErrorCodes.ValidationFailed), (refused.Status, refused.Reason));
    }
}
