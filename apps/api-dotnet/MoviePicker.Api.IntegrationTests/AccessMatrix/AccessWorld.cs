using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.IntegrationTests.Helpers;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.TestSupport.Passkeys;
using Xunit;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal sealed record AccessActor(string Name, HttpClient Client, string UserId, string Handle, string Email);

public sealed class AccessWorld : IAsyncLifetime
{
    public const string Password = "abcd1234";
    public const string WebOrigin = "https://web.integration.test";
    public const string KofiToken = "kofi-access-matrix";
    public const string AssistantClientId = "https://claude.ai/oauth/mcp-oauth-client-metadata";
    public const string AssistantCallback = "https://claude.ai/api/mcp/auth_callback";
    private const string SchedulerToken = "scheduler-access-matrix";
    private const string AssistantVerifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    private const string AssistantChallenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

    private const string Sessions = "auth_sessions";

    private static readonly Guid WindowsHello = Guid.Parse("08987058-cadc-4b81-b6e1-30de50dcbe96");

    private static readonly HashSet<string> CollectionsWrittenByAnyCall =
        new(StringComparer.Ordinal) { "admin_audit", "admin_audit_head", Sessions };

    private static readonly ProjectionDefinition<BsonDocument> SessionsWithoutLastVisit =
        Builders<BsonDocument>.Projection.Exclude("lastSeenAtUtc").Exclude("userAgent");

    private readonly ConcurrentDictionary<string, bool> _adminIds = new(StringComparer.Ordinal);
    private readonly Dictionary<string, AccessActor> _actors = new(StringComparer.Ordinal);
    private readonly Dictionary<AccessFamily, AccessScene> _untouchedScenes = [];
    private readonly MoviePickerApplicationFactory _root = new();
    private readonly WebApplicationFactory<Program> _factory;
    private string _openNightSlug = string.Empty;

    public AccessWorld() =>
        _factory = _root.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("KOFI_WEBHOOK_TOKEN", KofiToken);
            builder.ConfigureTestServices(services =>
            {
                services.AddSingleton<IAdminDirectory>(new ListedAdmins(_adminIds));
                services.AddSingleton<IGoogleOidcSchedulerTokenValidator, KnownSchedulerToken>();
                services.AddSingleton<IAssistantClientRegistry, KnownAssistant>();
                services.PostConfigureAll<HttpClientFactoryOptions>(options =>
                    options.HttpMessageHandlerBuilderActions.Add(handlers => handlers.PrimaryHandler = new OfflineHandler()));
            });
        });

    public IServiceProvider Services => _factory.Services;

    internal IReadOnlyList<RouteEndpoint> Endpoints =>
        [.. Services.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>()];

    internal IReadOnlyList<string> EmailsTo(string email) =>
        [.. _root.FakeEmail.SentMessages.Where(sent => sent.ToEmail == email).Select(sent => sent.HtmlBody)];

    public async Task InitializeAsync()
    {
        _root.FakeWebShell.Next = FakeWebShellSource.Shell;
        var host = await ActorAsync(AccessActors.Host);
        var night = await BodyOf(await host.Client.PostAsJsonAsync(
            "/api/v1/events",
            new { title = "Soirée ouverte", date = TestDates.Upcoming, time = "20:00" }));
        _openNightSlug = night.GetProperty("slug").GetString()!;
    }

    public async Task DisposeAsync()
    {
        await _factory.DisposeAsync();
        await _root.DisposeAsync();
    }

    internal HttpClient NewClient() =>
        _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

    internal async Task<AccessActor> ActorAsync(string name)
    {
        if (name == AccessActors.Visitor)
            return await NewActorAsync(name);
        if (!_actors.TryGetValue(name, out var actor))
            _actors[name] = actor = await NewActorAsync(name);
        return actor;
    }

    internal async Task<AccessScene> UntouchedSceneAsync(AccessFamily family)
    {
        if (!_untouchedScenes.TryGetValue(family, out var scene))
            _untouchedScenes[family] = scene = await family.OpenSceneAsync(this);
        return scene;
    }

    internal async Task<AccessActor> NewActorAsync(string name) => name switch
    {
        AccessActors.Visitor => new AccessActor(name, NewClient(), string.Empty, string.Empty, string.Empty),
        AccessActors.Guest or AccessActors.GuestParticipant => await NewGuestAsync(name),
        AccessActors.Machine => NewMachine(),
        AccessActors.ReadingAssistant => await NewAssistantAsync(name, allowActions: false),
        AccessActors.ActingAssistant => await NewAssistantAsync(name, allowActions: true),
        AccessActors.Admin => await NewAdminAsync(name),
        AccessActors.AdminWithoutPasskey => ListAsAdmin(await NewMemberAsync(name)),
        _ => await NewMemberAsync(name)
    };

    private async Task<AccessActor> NewMemberAsync(string name)
    {
        var client = NewClient();
        var email = $"u{Guid.NewGuid():N}@test.local";
        await BodyOf(await client.PostAsJsonAsync("/api/v1/auth/register", new { email, password = Password, displayName = name }));
        return await ProfileOfAsync(name, client, email);
    }

    private async Task<AccessActor> NewGuestAsync(string name)
    {
        var client = NewClient();
        await BodyOf(await client.PostAsJsonAsync($"/api/v1/events/{_openNightSlug}/guest-join", new { pseudo = $"Invité {Guid.NewGuid():N}"[..20] }));
        return await ProfileOfAsync(name, client, string.Empty);
    }

    private static async Task<AccessActor> ProfileOfAsync(string name, HttpClient client, string email)
    {
        var me = await BodyOf(await client.GetAsync("/api/v1/auth/me"));
        var handle = me.TryGetProperty("handle", out var found) ? found.GetString() : null;
        return new AccessActor(name, client, me.GetProperty("userId").GetString()!, handle ?? string.Empty, email);
    }

    private AccessActor ListAsAdmin(AccessActor actor)
    {
        _adminIds[actor.UserId] = true;
        return actor;
    }

    private async Task<AccessActor> NewAdminAsync(string name)
    {
        var admin = ListAsAdmin(await NewMemberAsync(name));
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        await EnrolPasskeyAsync(admin.Client, authenticator);
        await BodyOf(await admin.Client.PostAsync("/api/v1/auth/logout", null));
        var start = await BodyOf(await admin.Client.PostAsync("/api/v1/auth/passkeys/sign-in/options", null));
        await BodyOf(await admin.Client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-in",
            new
            {
                token = start.GetProperty("token").GetString(),
                credential = authenticator.Get(start.GetProperty("options").GetString()!)
            }));
        return admin;
    }

    internal static async Task<string> EnrolPasskeyAsync(HttpClient client, SoftwareAuthenticator? known = null)
    {
        using var temporary = known is null ? new SoftwareAuthenticator(WebOrigin, WindowsHello) : null;
        var authenticator = known ?? temporary!;
        await BodyOf(await client.PostAsJsonAsync("/api/v1/auth/me/passkeys", await NewPasskeyAsync(client, authenticator)));
        var passkeys = await BodyOf(await client.GetAsync("/api/v1/auth/me/passkeys"));
        return passkeys.GetProperty("items")[0].GetProperty("id").GetString()!;
    }

    internal static async Task<object> NewPasskeyAsync(HttpClient client, SoftwareAuthenticator? known = null)
    {
        using var temporary = known is null ? new SoftwareAuthenticator(WebOrigin, WindowsHello) : null;
        var start = await BodyOf(await client.PostAsJsonAsync("/api/v1/auth/me/passkeys/options", new { }));
        return new
        {
            token = start.GetProperty("token").GetString(),
            credential = (known ?? temporary!).Create(start.GetProperty("options").GetString()!)
        };
    }

    private AccessActor NewMachine()
    {
        var client = NewClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", SchedulerToken);
        return new AccessActor(AccessActors.Machine, client, string.Empty, string.Empty, string.Empty);
    }

    private async Task<AccessActor> NewAssistantAsync(string name, bool allowActions)
    {
        var account = await NewMemberAsync(name);
        var tokens = await ConnectAssistantAsync(account.Client, allowActions);
        var client = NewClient();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", tokens.GetProperty("access_token").GetString());
        client.DefaultRequestHeaders.Accept.ParseAdd("application/json, text/event-stream");
        return account with { Client = client };
    }

    internal static string AssistantAuthorizeQuery =>
        $"response_type=code&client_id={Uri.EscapeDataString(AssistantClientId)}"
        + $"&redirect_uri={Uri.EscapeDataString(AssistantCallback)}"
        + $"&code_challenge={AssistantChallenge}&code_challenge_method=S256&state=st&scope=read%20write";

    internal static async Task<string> AskForAssistantAsync(HttpClient browser)
    {
        var authorize = await browser.GetAsync($"/oauth/authorize?{AssistantAuthorizeQuery}");
        Assert.Equal(HttpStatusCode.Redirect, authorize.StatusCode);
        return authorize.Headers.Location!.AbsolutePath.Split('/')[^1];
    }

    internal static async Task<HttpContent> ApprovedCodeAsync(HttpClient browser, bool allowActions)
    {
        var requestId = await AskForAssistantAsync(browser);
        var approved = await BodyOf(await browser.PostAsJsonAsync(
            $"/api/v1/assistant-authorizations/{requestId}/approve", new { allowActions }));
        var redirect = new Uri(approved.GetProperty("redirectUrl").GetString()!);
        var code = redirect.Query.TrimStart('?').Split('&').Single(pair => pair.StartsWith("code=", StringComparison.Ordinal))["code=".Length..];
        return new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "authorization_code",
            ["code"] = Uri.UnescapeDataString(code),
            ["redirect_uri"] = AssistantCallback,
            ["client_id"] = AssistantClientId,
            ["code_verifier"] = AssistantVerifier
        });
    }

    internal static async Task<JsonElement> ConnectAssistantAsync(HttpClient browser, bool allowActions) =>
        await BodyOf(await browser.PostAsync("/oauth/token", await ApprovedCodeAsync(browser, allowActions)));

    internal static async Task<JsonElement> BodyOf(HttpResponseMessage response)
    {
        var text = await response.Content.ReadAsStringAsync();
        Assert.True(
            response.IsSuccessStatusCode,
            $"{response.RequestMessage?.Method} {response.RequestMessage?.RequestUri?.AbsolutePath} returned {(int)response.StatusCode}: {text}");
        return text.Length == 0 ? default : JsonElement.Parse(text);
    }

    internal async Task<IReadOnlyList<string>> ContentHashesAsync()
    {
        var database = Services.GetRequiredService<IMongoDatabase>();
        var hashes = await database.RunCommandAsync<BsonDocument>(new BsonDocument("dbHash", 1));
        var sessions = await database.GetCollection<BsonDocument>(Sessions)
            .Find(FilterDefinition<BsonDocument>.Empty)
            .SortBy(session => session["_id"])
            .Project(SessionsWithoutLastVisit)
            .ToListAsync();
        return
        [
            .. hashes["collections"].AsBsonDocument
                .Where(collection => !CollectionsWrittenByAnyCall.Contains(collection.Name))
                .Select(collection => $"{collection.Name} {collection.Value}"),
            $"{Sessions} {sessions.ToJson()}"
        ];
    }

    private sealed class ListedAdmins(ConcurrentDictionary<string, bool> ids) : IAdminDirectory
    {
        public IReadOnlyCollection<string> AdminUserIds => [.. ids.Keys];

        public bool IsAdmin(string? userId) => userId is not null && ids.ContainsKey(userId);
    }

    private sealed class KnownSchedulerToken : IGoogleOidcSchedulerTokenValidator
    {
        public bool IsConfigured => true;

        public Task<bool> IsValidAsync(string? bearerToken, CancellationToken ct) =>
            Task.FromResult(bearerToken == SchedulerToken);
    }

    private sealed class KnownAssistant : IAssistantClientRegistry
    {
        public Task<AssistantClient?> ResolveAsync(string clientId, CancellationToken ct = default) =>
            Task.FromResult(clientId == AssistantClientId
                ? new AssistantClient(AssistantClientId, "Claude", [AssistantCallback])
                : null);
    }

    private sealed class OfflineHandler : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound) { RequestMessage = request });
    }
}
