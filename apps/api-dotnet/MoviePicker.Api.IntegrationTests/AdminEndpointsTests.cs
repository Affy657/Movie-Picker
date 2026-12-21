using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.TestSupport.Passkeys;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AdminEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Password = "abcd1234";
    private const string WebOrigin = "https://web.integration.test";
    private const string UsagePath = "/api/v1/admin/usage";
    private const string AuditPath = "/api/v1/admin/audit";
    private const string SessionPath = "/api/v1/admin/session";
    private const string AccountsPath = "/api/v1/admin/accounts";
    private const string MePath = "/api/v1/auth/me";
    private const string FetchSiteHeader = "Sec-Fetch-Site";
    private static readonly Guid WindowsHello = Guid.Parse("08987058-cadc-4b81-b6e1-30de50dcbe96");

    private sealed class ListedAdmins : IAdminDirectory
    {
        private readonly ConcurrentDictionary<string, bool> _ids = new(StringComparer.Ordinal);

        public void Add(string userId) => _ids[userId] = true;

        public bool IsAdmin(string? userId) => userId is not null && _ids.ContainsKey(userId);
    }

    private readonly ListedAdmins _admins = new();
    private readonly WebApplicationFactory<Program> _factory;

    public AdminEndpointsTests(MoviePickerApplicationFactory factory) =>
        _factory = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.AddSingleton<IAdminDirectory>(_admins)));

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
        var (client, userId) = await AdminWithPasswordAsync();
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        var start = await client.PostAsJsonAsync("/api/v1/auth/me/passkeys/options", new StartPasskeyRegistrationRequest());
        var registration = (await start.Content.ReadFromJsonAsync<PasskeyOptionsResponse>())!;
        var added = await client.PostAsJsonAsync(
            "/api/v1/auth/me/passkeys",
            new FinishPasskeyCeremonyRequest { Token = registration.Token, Credential = authenticator.Create(registration.Options) });
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/v1/auth/logout", null)).StatusCode);

        var signInStart = await client.PostAsync("/api/v1/auth/passkeys/sign-in/options", null);
        var assertion = (await signInStart.Content.ReadFromJsonAsync<PasskeyOptionsResponse>())!;
        var signIn = await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-in",
            new FinishPasskeyCeremonyRequest { Token = assertion.Token, Credential = authenticator.Get(assertion.Options) });
        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        return (client, userId);
    }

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

    [Fact]
    public async Task AnyoneButAnAdministrator_IsAnsweredAsIfTheConsoleDidNotExist()
    {
        var anonymous = _factory.CreateClient();
        var (member, _) = await RegisterAsync();
        var unknownRoute = await ErrorOf(await anonymous.GetAsync("/api/v1/admin/nothing-here"));

        Assert.Equal(HttpStatusCode.NotFound, unknownRoute.Status);
        foreach (var client in new[] { anonymous, member })
        {
            foreach (var path in new[] { SessionPath, UsagePath, AuditPath, AccountsPath })
                Assert.Equal(unknownRoute, await ErrorOf(await client.GetAsync(path)));
        }
    }

    [Fact]
    public async Task AnAdministratorSignedInWithoutAPasskey_IsRefusedAndTheRefusalIsJournaled()
    {
        var (byPassword, adminId) = await AdminWithPasswordAsync();

        var refused = await ErrorOf(await byPassword.GetAsync(UsagePath));

        Assert.Equal(HttpStatusCode.Forbidden, refused.Status);
        Assert.Equal(ErrorCodes.AdminPasskeyRequired, refused.Reason);
        var (byPasskey, _) = await AdminWithPasskeyAsync();
        using var journal = await ReadJsonAsync(await byPasskey.GetAsync(AuditPath));
        var denial = journal.RootElement.GetProperty("items").EnumerateArray()
            .Single(item => item.GetProperty("actorUserId").GetString() == adminId);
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
            ["since", "until", "days", "hasCounts", "accounts", "events", "arrivals", "ratings", "funnel"],
            FieldsOf(usageBody.RootElement));
        Assert.Equal(7, usageBody.RootElement.GetProperty("days").GetInt32());
        Assert.True(usageBody.RootElement.GetProperty("accounts").GetProperty("total").GetInt64() >= 1);
        Assert.Equal(5, usageBody.RootElement.GetProperty("funnel").GetArrayLength());

        Assert.Equal(HttpStatusCode.OK, audit.StatusCode);
        using var auditBody = await ReadJsonAsync(audit);
        Assert.Equal(["items", "nextBefore", "chain", "brokenAtSeq"], FieldsOf(auditBody.RootElement));
    }

    [Fact]
    public async Task AnAdministrator_FindsAnAccountByItsEmail_WhichTheListShowsMaskedWithTheConsoleFieldsOnly()
    {
        var email = $"Lea.{Guid.NewGuid():N}@Test.Local";
        var (_, memberId) = await RegisterAsync(email);
        var (admin, _) = await AdminWithPasskeyAsync();

        var response = await admin.GetAsync(AccountsPath + "?q=" + Uri.EscapeDataString(email.ToUpperInvariant()));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var raw = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(email.ToLowerInvariant(), raw, StringComparison.OrdinalIgnoreCase);
        using var body = JsonDocument.Parse(raw);
        Assert.Equal(["items", "total", "counts", "nextCursor"], FieldsOf(body.RootElement));
        Assert.Equal(["all", "members", "guests"], FieldsOf(body.RootElement.GetProperty("counts")));
        Assert.Equal(1, body.RootElement.GetProperty("total").GetInt64());
        var item = Assert.Single(body.RootElement.GetProperty("items").EnumerateArray().ToList());
        Assert.Equal(
            [
                "id", "handle", "displayName", "maskedEmail", "emailVerified", "signInMethods", "isGuest", "createdAt",
                "lastSeenAt", "guestExpiresAt", "avatarId", "avatarFrame", "guestEventTitle"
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

        using var first = await ReadJsonAsync(await admin.GetAsync(AccountsPath + "?kind=members&createdWithin=7d&limit=1"));
        var cursor = first.RootElement.GetProperty("nextCursor").GetString()!;
        using var second = await ReadJsonAsync(await admin.GetAsync(AccountsPath + "?kind=members&createdWithin=7d&limit=1&cursor=" + cursor));

        Assert.Equal(newestId, first.RootElement.GetProperty("items")[0].GetProperty("id").GetString());
        Assert.Equal(adminId, second.RootElement.GetProperty("items")[0].GetProperty("id").GetString());
    }

    public static TheoryData<string> AccountQueriesOutOfBounds =>
    [
        AccountsPath + "?limit=51",
        AccountsPath + "?limit=0",
        AccountsPath + "?kind=suspended",
        AccountsPath + "?sort=oldest",
        AccountsPath + "?createdWithin=1y",
        AccountsPath + "?q=" + new string('a', 101),
        AccountsPath + "?cursor=garbage"
    ];

    [Theory]
    [MemberData(nameof(AccountQueriesOutOfBounds))]
    public async Task AnAccountQueryOutOfBounds_IsRefused(string path)
    {
        var (client, _) = await AdminWithPasskeyAsync();

        var refused = await ErrorOf(await client.GetAsync(path));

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
}
