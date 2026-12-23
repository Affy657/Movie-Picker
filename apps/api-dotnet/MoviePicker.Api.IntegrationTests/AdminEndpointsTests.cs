using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.Passkeys;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.IntegrationTests.Helpers;
using MoviePicker.Api.TestSupport.Passkeys;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed partial class AdminEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Password = "abcd1234";
    private const string WebOrigin = "https://web.integration.test";
    private const string UsagePath = "/api/v1/admin/usage";
    private const string AuditPath = "/api/v1/admin/audit";
    private const string SessionPath = "/api/v1/admin/session";
    private const string AccountsPath = "/api/v1/admin/accounts/search";
    private const string PasskeysPath = "/api/v1/auth/me/passkeys";
    private const string MePath = "/api/v1/auth/me";
    private const string FetchSiteHeader = "Sec-Fetch-Site";
    private static readonly Guid WindowsHello = Guid.Parse("08987058-cadc-4b81-b6e1-30de50dcbe96");

    private sealed class ListedAdmins : IAdminDirectory
    {
        private readonly ConcurrentDictionary<string, bool> _ids = new(StringComparer.Ordinal);

        public IReadOnlyCollection<string> AdminUserIds => [.. _ids.Keys];

        public void Add(string userId) => _ids[userId] = true;

        public bool IsAdmin(string? userId) => userId is not null && _ids.ContainsKey(userId);
    }

    private readonly ListedAdmins _admins = new();
    private readonly WebApplicationFactory<Program> _factory;
    private readonly FakeEmailSender _emails;

    public AdminEndpointsTests(MoviePickerApplicationFactory factory)
    {
        _emails = factory.FakeEmail;
        _factory = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.AddSingleton<IAdminDirectory>(_admins)));
    }

    private Task<(HttpClient Client, string UserId)> RegisterAsync() => RegisterAsync($"u{Guid.NewGuid():N}@test.local");

    private async Task<(HttpClient Client, string UserId)> RegisterAsync(string email)
    {
        var client = _factory.CreateClient();
        var register = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = Password, DisplayName = "Régie" });
        register.EnsureSuccessStatusCode();
        using var me = await ReadJsonAsync(await client.GetAsync(MePath));
        return (client, me.RootElement.GetProperty("userId").GetString()!);
    }

    private async Task<(HttpClient Client, string UserId)> AdminWithPasswordAsync()
    {
        var (client, userId) = await RegisterAsync();
        _admins.Add(userId);
        return (client, userId);
    }

    private async Task<(HttpClient Client, string UserId)> AdminWithPasskeyAsync()
    {
        var (client, userId, _) = await AdminWithPasskeyAndPasswordAsync();
        return (client, userId);
    }

    private async Task<(HttpClient Client, string UserId, string Email)> AdminWithPasskeyAndPasswordAsync()
    {
        var email = $"u{Guid.NewGuid():N}@test.local";
        var (client, userId) = await RegisterAsync(email);
        _admins.Add(userId);
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        Assert.Equal(HttpStatusCode.Created, (await EnrolAsync(client, authenticator)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/v1/auth/logout", null)).StatusCode);

        var signInStart = await client.PostAsync("/api/v1/auth/passkeys/sign-in/options", null);
        var assertion = (await signInStart.Content.ReadFromJsonAsync<PasskeyOptionsResponse>())!;
        var signIn = await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-in",
            new FinishPasskeyCeremonyRequest { Token = assertion.Token, Credential = authenticator.Get(assertion.Options) });
        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        return (client, userId, email);
    }

    private static async Task<HttpResponseMessage> EnrolAsync(HttpClient client, SoftwareAuthenticator authenticator)
    {
        var start = await client.PostAsJsonAsync(PasskeysPath + "/options", new StartPasskeyRegistrationRequest());
        if (!start.IsSuccessStatusCode)
            return start;
        var registration = (await start.Content.ReadFromJsonAsync<PasskeyOptionsResponse>())!;
        return await client.PostAsJsonAsync(
            PasskeysPath,
            new FinishPasskeyCeremonyRequest { Token = registration.Token, Credential = authenticator.Create(registration.Options) });
    }

    private static Task<HttpResponseMessage> SearchAsync(HttpClient client, object body) => client.PostAsJsonAsync(AccountsPath, body);

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync());

    private static async Task<(HttpStatusCode Status, string? Reason, string? Message)> ErrorOf(HttpResponseMessage response)
    {
        using var body = await ReadJsonAsync(response);
        var root = body.RootElement;
        return (
            response.StatusCode,
            root.TryGetProperty("reason", out var reason) ? reason.GetString() : null,
            root.TryGetProperty("message", out var message) ? message.GetString() : null);
    }

    private static string[] FieldsOf(JsonElement element) => [.. element.EnumerateObject().Select(property => property.Name)];

    public static TheoryData<string, string> ConsoleRequests => new()
    {
        { "GET", SessionPath },
        { "GET", UsagePath },
        { "GET", AuditPath },
        { "GET", AccountsPath },
        { "GET", "/api/v1/admin/accounts" },
        { "GET", "/api/v1/admin" },
        { "POST", AccountsPath },
        { "POST", SessionPath },
        { "PUT", SessionPath },
        { "DELETE", AuditPath },
        { "PATCH", UsagePath },
        { "OPTIONS", SessionPath }
    };

    [Theory]
    [MemberData(nameof(ConsoleRequests))]
    public async Task AnyoneButAnAdministrator_IsAnsweredAsIfTheConsoleDidNotExist(string method, string path)
    {
        var anonymous = _factory.CreateClient();
        var (member, _) = await RegisterAsync();
        var unknownRoute = await ErrorOf(await anonymous.GetAsync("/api/v1/admin/nothing-here"));

        Assert.Equal(HttpStatusCode.NotFound, unknownRoute.Status);
        foreach (var client in new[] { anonymous, member })
        {
            using var request = new HttpRequestMessage(new HttpMethod(method), path)
            {
                Content = method == "GET" ? null : JsonContent.Create(new { })
            };
            Assert.Equal(unknownRoute, await ErrorOf(await client.SendAsync(request)));
        }
    }

    [Fact]
    public async Task AHeadRequest_FromAnyoneButAnAdministrator_IsNotFoundToo()
    {
        var (member, _) = await RegisterAsync();

        foreach (var client in new[] { _factory.CreateClient(), member })
        {
            using var request = new HttpRequestMessage(HttpMethod.Head, SessionPath);
            Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(request)).StatusCode);
        }
    }

    [Fact]
    public async Task AnAdministratorSignedInWithoutAPasskey_IsRefusedAndTheRefusalIsJournaled()
    {
        var (byPassword, adminId) = await AdminWithPasswordAsync();

        var refused = await ErrorOf(await byPassword.GetAsync(UsagePath));

        Assert.Equal(HttpStatusCode.Forbidden, refused.Status);
        Assert.Equal(ErrorCodes.AdminPasskeyRequired, refused.Reason);
        using (var body = await ReadJsonAsync(await byPassword.GetAsync(SessionPath)))
            Assert.Equal("email", body.RootElement.GetProperty("params").GetProperty("method").GetString());
        var (byPasskey, _) = await AdminWithPasskeyAsync();
        using var journal = await ReadJsonAsync(await byPasskey.GetAsync(AuditPath + "?limit=100"));
        var denial = journal.RootElement.GetProperty("items").EnumerateArray()
            .First(item => item.GetProperty("actorUserId").GetString() == adminId);
        Assert.Equal("console_access_denied", denial.GetProperty("action").GetString());
        Assert.Equal("email", denial.GetProperty("reason").GetString());
        Assert.Equal("intact", journal.RootElement.GetProperty("chain").GetString());
    }

    [Fact]
    public async Task AnAdministratorSignedInWithAPasskey_ReadsTheConsole()
    {
        var (client, _) = await AdminWithPasskeyAsync();

        var session = await client.GetAsync(SessionPath);
        var usage = await client.GetAsync(UsagePath + "?days=7");
        var audit = await client.GetAsync(AuditPath + "?limit=5");

        Assert.Equal(HttpStatusCode.OK, session.StatusCode);
        using var sessionBody = await ReadJsonAsync(session);
        Assert.Equal(["authMethod", "writableUntil"], FieldsOf(sessionBody.RootElement));
        Assert.Equal("passkey", sessionBody.RootElement.GetProperty("authMethod").GetString());
        Assert.Equal(JsonValueKind.String, sessionBody.RootElement.GetProperty("writableUntil").ValueKind);

        Assert.Equal(HttpStatusCode.OK, usage.StatusCode);
        using var usageBody = await ReadJsonAsync(usage);
        Assert.Equal(
            ["since", "until", "days", "hasCounts", "accounts", "members", "events", "arrivals", "ratings", "funnel"],
            FieldsOf(usageBody.RootElement));
        Assert.Equal(7, usageBody.RootElement.GetProperty("days").GetInt32());
        Assert.True(usageBody.RootElement.GetProperty("accounts").GetProperty("total").GetInt64() >= 1);
        Assert.Equal(5, usageBody.RootElement.GetProperty("funnel").GetArrayLength());

        Assert.Equal(HttpStatusCode.OK, audit.StatusCode);
        using var auditBody = await ReadJsonAsync(audit);
        Assert.Equal(["items", "nextBefore", "chain", "brokenAtSeq"], FieldsOf(auditBody.RootElement));
        Assert.Equal(
            ["seq", "at", "actorUserId", "action", "targetUserId", "targetHandle", "isTargetDeleted", "reason", "traceId", "previousHash", "hash"],
            FieldsOf(auditBody.RootElement.GetProperty("items")[0]));
    }

    [Fact]
    public async Task AnAdministrator_FindsAnAccountByItsEmail_WhichTheListShowsMaskedWithTheConsoleFieldsOnly()
    {
        var email = $"Lea.{Guid.NewGuid():N}@Test.Local";
        var (_, memberId) = await RegisterAsync(email);
        var (admin, _) = await AdminWithPasskeyAsync();

        var response = await SearchAsync(admin, new { q = email.ToUpperInvariant() });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var raw = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(email.ToLowerInvariant(), raw, StringComparison.OrdinalIgnoreCase);
        using var body = JsonDocument.Parse(raw);
        Assert.Equal(["items", "total", "counts", "nextCursor"], FieldsOf(body.RootElement));
        Assert.Equal(["all", "members", "guests", "suspended"], FieldsOf(body.RootElement.GetProperty("counts")));
        Assert.Equal(1, body.RootElement.GetProperty("total").GetInt64());
        var item = Assert.Single(body.RootElement.GetProperty("items").EnumerateArray().ToList());
        Assert.Equal(
            [
                "id", "handle", "displayName", "maskedEmail", "emailVerified", "signInMethods", "isGuest", "createdAt",
                "lastSeenAt", "guestExpiresAt", "suspendedAt", "avatarId", "avatarFrame"
            ],
            FieldsOf(item));
        Assert.Equal(memberId, item.GetProperty("id").GetString());
        Assert.Equal("l***@test.local", item.GetProperty("maskedEmail").GetString());
        Assert.Equal(["password"], item.GetProperty("signInMethods").EnumerateArray().Select(method => method.GetString()));
        Assert.Equal(JsonValueKind.String, item.GetProperty("lastSeenAt").ValueKind);
    }

    [Fact]
    public async Task AnAdministrator_ListsTheNewestAccountsFirst_PageByPage()
    {
        var (admin, adminId) = await AdminWithPasskeyAsync();
        var (_, newestId) = await RegisterAsync();

        using var first = await ReadJsonAsync(await SearchAsync(admin, new { kind = "members", createdWithin = "7d", limit = 1 }));
        var cursor = first.RootElement.GetProperty("nextCursor").GetString()!;
        using var second = await ReadJsonAsync(await SearchAsync(admin, new { kind = "members", createdWithin = "7d", limit = 1, cursor }));

        Assert.Equal(newestId, first.RootElement.GetProperty("items")[0].GetProperty("id").GetString());
        Assert.Equal(adminId, second.RootElement.GetProperty("items")[0].GetProperty("id").GetString());
    }

    public static TheoryData<string> AccountQueriesOutOfBounds =>
    [
        """{"limit":51}""",
        """{"limit":0}""",
        """{"kind":"banned"}""",
        """{"sort":"oldest"}""",
        """{"createdWithin":"1y"}""",
        "{\"q\":\"" + new string('a', 101) + "\"}",
        """{"cursor":"garbage"}"""
    ];

    [Theory]
    [MemberData(nameof(AccountQueriesOutOfBounds))]
    public async Task AnAccountQueryOutOfBounds_IsRefused(string body)
    {
        var (client, _) = await AdminWithPasskeyAsync();

        var refused = await ErrorOf(await client.PostAsync(AccountsPath, new StringContent(body, System.Text.Encoding.UTF8, "application/json")));

        Assert.Equal(HttpStatusCode.BadRequest, refused.Status);
        Assert.Equal(ErrorCodes.ValidationFailed, refused.Reason);
    }

    [Theory]
    [InlineData(UsagePath + "?days=0")]
    [InlineData(UsagePath + "?days=91")]
    [InlineData(AuditPath + "?limit=101")]
    [InlineData(AuditPath + "?before=0")]
    public async Task AQueryOutOfBounds_IsRefused(string path)
    {
        var (client, _) = await AdminWithPasskeyAsync();

        var refused = await ErrorOf(await client.GetAsync(path));

        Assert.Equal(HttpStatusCode.BadRequest, refused.Status);
        Assert.Equal(ErrorCodes.ValidationFailed, refused.Reason);
    }

    [Theory]
    [InlineData("text/plain")]
    [InlineData("application/x-www-form-urlencoded")]
    [InlineData("multipart/form-data; boundary=x")]
    public async Task ASearchWithoutAJsonBody_IsRefused(string contentType)
    {
        var (client, _) = await AdminWithPasskeyAsync();
        using var content = new StringContent("{}");
        content.Headers.ContentType = System.Net.Http.Headers.MediaTypeHeaderValue.Parse(contentType);

        var refused = await ErrorOf(await client.PostAsync(AccountsPath, content));

        Assert.Equal(HttpStatusCode.BadRequest, refused.Status);
        Assert.Equal(ErrorCodes.JsonBodyRequired, refused.Reason);
    }

    [Fact]
    public async Task AnAdministratorWithAPasskey_CannotAddAnotherFromAPasswordSession()
    {
        var (client, _, email) = await AdminWithPasskeyAndPasswordAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/v1/auth/logout", null)).StatusCode);
        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest { Email = email, Password = Password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        var refused = await ErrorOf(await client.PostAsJsonAsync(PasskeysPath + "/options", new StartPasskeyRegistrationRequest()));

        Assert.Equal(HttpStatusCode.Forbidden, refused.Status);
        Assert.Equal(ErrorCodes.AdminPasskeyChangeRequiresPasskey, refused.Reason);
    }

    [Fact]
    public async Task AnAdministratorSignedInByPasskey_AddsAnother_AndTheJournalSaysSo()
    {
        var (client, adminId) = await AdminWithPasskeyAsync();
        using var second = new SoftwareAuthenticator(WebOrigin, WindowsHello);

        Assert.Equal(HttpStatusCode.Created, (await EnrolAsync(client, second)).StatusCode);

        using var journal = await ReadJsonAsync(await client.GetAsync(AuditPath + "?limit=100"));
        var added = journal.RootElement.GetProperty("items").EnumerateArray()
            .Where(item => item.GetProperty("actorUserId").GetString() == adminId)
            .Select(item => item.GetProperty("action").GetString())
            .ToList();
        Assert.Equal(["admin_passkey_added", "admin_passkey_added"], added);
        Assert.Equal("intact", journal.RootElement.GetProperty("chain").GetString());
    }

    [Fact]
    public async Task ARequestSentFromAnotherSite_IsRefused()
    {
        var (client, _) = await AdminWithPasskeyAsync();
        using var request = new HttpRequestMessage(HttpMethod.Get, SessionPath);
        request.Headers.Add(FetchSiteHeader, "cross-site");

        var refused = await ErrorOf(await client.SendAsync(request));

        Assert.Equal(HttpStatusCode.Forbidden, refused.Status);
        Assert.Equal(ErrorCodes.Forbidden, refused.Reason);
    }

    [Fact]
    public async Task TheProfile_SaysWhetherTheAccountAdministersTheSite_WhateverTheSignInMethod()
    {
        var (admin, _) = await AdminWithPasswordAsync();
        var (member, _) = await RegisterAsync();

        using var adminProfile = await ReadJsonAsync(await admin.GetAsync(MePath));
        using var memberProfile = await ReadJsonAsync(await member.GetAsync(MePath));

        Assert.True(adminProfile.RootElement.GetProperty("isAdmin").GetBoolean());
        Assert.False(memberProfile.RootElement.GetProperty("isAdmin").GetBoolean());
    }

    [GeneratedRegex(@"/reset\?token=([A-Za-z0-9_-]+)")]
    private static partial Regex ResetTokenRegex();

    private async Task<string> ResetTokenSentToAsync(HttpClient client, string email)
    {
        var request = await client.PostAsJsonAsync("/api/v1/auth/password-reset/request", new PasswordResetRequest { Email = email, Locale = "fr" });
        Assert.Equal(HttpStatusCode.Accepted, request.StatusCode);
        var message = _emails.SentMessages.Single(sent => sent.ToEmail == email && sent.Tag == "password-reset");
        return ResetTokenRegex().Match(message.HtmlBody).Groups[1].Value;
    }

    private static async Task<HttpStatusCode> SignInWithPasskeyAsync(HttpClient client, SoftwareAuthenticator authenticator)
    {
        var start = await client.PostAsync("/api/v1/auth/passkeys/sign-in/options", null);
        var assertion = (await start.Content.ReadFromJsonAsync<PasskeyOptionsResponse>())!;
        var signIn = await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-in",
            new FinishPasskeyCeremonyRequest { Token = assertion.Token, Credential = authenticator.Get(assertion.Options) });
        return signIn.StatusCode;
    }

    [Fact]
    public async Task ResettingThePasswordOfAnAdministrator_KeepsItsPasskeys_JournalsTheReset_AndSendsAnAlert()
    {
        var email = $"u{Guid.NewGuid():N}@test.local";
        var (client, adminId) = await RegisterAsync(email);
        _admins.Add(adminId);
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        Assert.Equal(HttpStatusCode.Created, (await EnrolAsync(client, authenticator)).StatusCode);
        var token = await ResetTokenSentToAsync(_factory.CreateClient(), email);

        var confirm = await _factory.CreateClient().PostAsJsonAsync(
            "/api/v1/auth/password-reset/confirm",
            new PasswordResetConfirmRequest { Token = token, NewPassword = "newpass1A" });

        Assert.Equal(HttpStatusCode.OK, confirm.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync(MePath)).StatusCode);
        var byPasskey = _factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, await SignInWithPasskeyAsync(byPasskey, authenticator));
        using var journal = await ReadJsonAsync(await byPasskey.GetAsync(AuditPath + "?limit=100"));
        var actions = journal.RootElement.GetProperty("items").EnumerateArray()
            .Where(item => item.GetProperty("actorUserId").GetString() == adminId)
            .Select(item => item.GetProperty("action").GetString())
            .ToList();
        Assert.Equal(["admin_password_reset", "admin_passkey_added"], actions);
        Assert.Equal("intact", journal.RootElement.GetProperty("chain").GetString());
        Assert.Contains(_emails.SentMessages, sent => sent.ToEmail == email && sent.Tag == AdminPasskeyChanges.ResetEmailTag);
    }

    private WebApplicationFactory<Program> WithAConsoleLimiterOfOneRequest() =>
        _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.PostConfigure<RateLimiterOptions>(options =>
                options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
                    context.Request.Path.StartsWithSegments("/api/v1/admin")
                        ? RateLimitPartition.GetFixedWindowLimiter(
                            "console",
                            _ => new FixedWindowRateLimiterOptions { PermitLimit = 1, QueueLimit = 0, Window = TimeSpan.FromHours(1) })
                        : RateLimitPartition.GetNoLimiter("elsewhere")))));

    [Theory]
    [MemberData(nameof(ConsoleRequests))]
    public async Task AnyoneButAnAdministrator_IsNeverToldTheConsoleIsRateLimited(string method, string path)
    {
        var limited = WithAConsoleLimiterOfOneRequest();
        var member = limited.CreateClient();
        Assert.Equal(
            HttpStatusCode.Created,
            (await member.PostAsJsonAsync(
                "/api/v1/auth/register",
                new RegisterRequest { Email = $"u{Guid.NewGuid():N}@test.local", Password = Password, DisplayName = "Régie" })).StatusCode);

        foreach (var client in new[] { limited.CreateClient(), member, limited.CreateClient(), member })
        {
            using var request = new HttpRequestMessage(new HttpMethod(method), path)
            {
                Content = method == "GET" ? null : JsonContent.Create(new { })
            };
            Assert.Equal(HttpStatusCode.NotFound, (await client.SendAsync(request)).StatusCode);
        }
    }

    [Fact]
    public async Task AnAdministrator_StillMeetsTheConsoleRateLimit()
    {
        var limited = WithAConsoleLimiterOfOneRequest();
        var client = limited.CreateClient();
        var email = $"u{Guid.NewGuid():N}@test.local";
        Assert.Equal(
            HttpStatusCode.Created,
            (await client.PostAsJsonAsync("/api/v1/auth/register", new RegisterRequest { Email = email, Password = Password, DisplayName = "Régie" })).StatusCode);
        using var me = await ReadJsonAsync(await client.GetAsync(MePath));
        _admins.Add(me.RootElement.GetProperty("userId").GetString()!);

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(SessionPath)).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await client.GetAsync(SessionPath)).StatusCode);
    }
}
