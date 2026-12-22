using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AssistantConnectionEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string ClientId = "https://claude.ai/oauth/mcp-oauth-client-metadata";
    private const string Callback = "https://claude.ai/api/mcp/auth_callback";
    private const string Verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    private const string Challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

    private sealed class ClaudeOnly : IAssistantClientRegistry
    {
        public Task<AssistantClient?> ResolveAsync(string clientId, CancellationToken ct = default) =>
            Task.FromResult(clientId == ClientId ? new AssistantClient(ClientId, "Claude", [Callback]) : null);
    }

    private readonly WebApplicationFactory<Program> _factory;

    public AssistantConnectionEndpointsTests(MoviePickerApplicationFactory factory) =>
        _factory = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.AddSingleton<IAssistantClientRegistry, ClaudeOnly>()));

    private HttpClient NoRedirects() => _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

    private async Task<HttpClient> SignedInBrowserAsync()
    {
        var browser = NoRedirects();
        var reg = await browser.PostAsJsonAsync(
            "/api/v1/auth/register",
            new { email = $"u{Guid.NewGuid():N}@test.local", password = "abcd1234", displayName = "Assistée" });
        reg.EnsureSuccessStatusCode();
        IntegrationTestAuth.ApplySessionCookie(browser, reg);
        return browser;
    }

    private static string QueryValue(Uri url, string key)
    {
        var pair = url.Query.TrimStart('?').Split('&').Single(p => p.StartsWith(key + "=", StringComparison.Ordinal));
        return Uri.UnescapeDataString(pair[(key.Length + 1)..]);
    }

    private static async Task<(string RequestId, string BindingCookie)> StartAsync(HttpClient browser, string scope = "read write")
    {
        var authorize = await browser.GetAsync(
            "/oauth/authorize?response_type=code"
            + $"&client_id={Uri.EscapeDataString(ClientId)}&redirect_uri={Uri.EscapeDataString(Callback)}"
            + $"&code_challenge={Challenge}&code_challenge_method=S256&state=st&scope={Uri.EscapeDataString(scope)}");
        Assert.Equal(HttpStatusCode.Redirect, authorize.StatusCode);
        var location = authorize.Headers.Location!;
        Assert.StartsWith("/autoriser/", location.AbsolutePath, StringComparison.Ordinal);
        var cookie = authorize.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith(AuthConstants.AssistantRequestCookieName + "=", StringComparison.Ordinal));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        return (location.AbsolutePath["/autoriser/".Length..], cookie.Split(';')[0]);
    }

    private static async Task<HttpResponseMessage> ApproveAsync(HttpClient browser, string requestId, string? bindingCookie, bool allowActions)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, $"/api/v1/assistant-authorizations/{requestId}/approve")
        {
            Content = JsonContent.Create(new { allowActions })
        };
        var session = browser.DefaultRequestHeaders.GetValues("Cookie").Single();
        request.Headers.Remove("Cookie");
        request.Headers.Add("Cookie", bindingCookie is null ? session : $"{session}; {bindingCookie}");
        return await browser.SendAsync(request);
    }

    private async Task<JsonElement> TokenAsync(params (string Key, string Value)[] form)
    {
        var response = await NoRedirects().PostAsync("/oauth/token",
            new FormUrlEncodedContent(form.Select(p => new KeyValuePair<string, string>(p.Key, p.Value))));
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        return await response.Content.ReadFromJsonAsync<JsonElement>();
    }

    private async Task<(HttpClient Browser, JsonElement Tokens)> ConnectAsync(bool allowActions)
    {
        var browser = await SignedInBrowserAsync();
        var (requestId, binding) = await StartAsync(browser);
        var approved = await ApproveAsync(browser, requestId, binding, allowActions);
        approved.EnsureSuccessStatusCode();
        var redirect = new Uri((await approved.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("redirectUrl").GetString()!);
        Assert.Equal("st", QueryValue(redirect, "state"));
        var tokens = await TokenAsync(
            ("grant_type", "authorization_code"),
            ("code", QueryValue(redirect, "code")),
            ("redirect_uri", Callback),
            ("client_id", ClientId),
            ("code_verifier", Verifier));
        return (browser, tokens);
    }

    private async Task<HttpResponseMessage> McpAsync(string? accessToken, string method, object parameters)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/mcp")
        {
            Content = new StringContent(
                JsonSerializer.Serialize(new { jsonrpc = "2.0", id = 1, method, @params = parameters }),
                Encoding.UTF8,
                "application/json")
        };
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        request.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
        request.Headers.Add("MCP-Protocol-Version", "2025-11-25");
        if (accessToken is not null)
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return await NoRedirects().SendAsync(request);
    }

    private static async Task<JsonElement> ResultOfAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        var json = body.TrimStart().StartsWith('{')
            ? body
            : body.Split('\n').Last(line => line.StartsWith("data:", StringComparison.Ordinal))["data:".Length..];
        return JsonElement.Parse(json).GetProperty("result");
    }

    private static JsonElement ToolPayload(JsonElement result)
    {
        Assert.False(result.TryGetProperty("isError", out var isError) && isError.GetBoolean(), result.GetRawText());
        return JsonElement.Parse(result.GetProperty("content")[0].GetProperty("text").GetString()!);
    }

    [Fact]
    public async Task Discovery_DescribesTheResourceAndTheAuthorizationServerForClaude()
    {
        var client = NoRedirects();

        var resource = await client.GetFromJsonAsync<JsonElement>("/.well-known/oauth-protected-resource/mcp");
        var server = await client.GetFromJsonAsync<JsonElement>("/.well-known/oauth-authorization-server");

        Assert.EndsWith("/mcp", resource.GetProperty("resource").GetString(), StringComparison.Ordinal);
        Assert.Equal(server.GetProperty("issuer").GetString(), resource.GetProperty("authorization_servers")[0].GetString());
        Assert.True(server.GetProperty("client_id_metadata_document_supported").GetBoolean());
        Assert.Equal("none", server.GetProperty("token_endpoint_auth_methods_supported")[0].GetString());
        Assert.Equal("S256", server.GetProperty("code_challenge_methods_supported")[0].GetString());
    }

    [Fact]
    public async Task Mcp_WithoutAToken_PointsClaudeToTheResourceMetadata()
    {
        var response = await McpAsync(null, "tools/list", new { });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        var challenge = response.Headers.WwwAuthenticate.ToString();
        Assert.Contains("resource_metadata=\"", challenge, StringComparison.Ordinal);
        Assert.Contains("/.well-known/oauth-protected-resource/mcp\"", challenge, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Authorize_RefusesAClientThatIsNotAllowListed()
    {
        var response = await NoRedirects().GetAsync(
            "/oauth/authorize?response_type=code&client_id=https%3A%2F%2Fevil.example%2Fc.json"
            + $"&redirect_uri={Uri.EscapeDataString(Callback)}&code_challenge={Challenge}&code_challenge_method=S256");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("assistant_client_not_allowed", await response.Content.ReadAsStringAsync(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task Approve_FromABrowserWithoutTheRequestCookie_IsRefused()
    {
        var browser = await SignedInBrowserAsync();
        var (requestId, _) = await StartAsync(browser);
        var other = await SignedInBrowserAsync();

        var response = await ApproveAsync(other, requestId, null, allowActions: true);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task ConsentScreen_ShowsWhoAsks()
    {
        var browser = await SignedInBrowserAsync();
        var (requestId, _) = await StartAsync(browser);

        var view = await browser.GetFromJsonAsync<JsonElement>($"/api/v1/assistant-authorizations/{requestId}");

        Assert.Equal("Claude", view.GetProperty("clientName").GetString());
        Assert.Equal("claude.ai", view.GetProperty("returnHost").GetString());
        Assert.True(view.GetProperty("requestsActions").GetBoolean());
    }

    [Fact]
    public async Task ConnectedClaude_ReadsTheWatchlistAndCannotActWithAReadOnlyGrant()
    {
        var (_, tokens) = await ConnectAsync(allowActions: false);
        var access = tokens.GetProperty("access_token").GetString()!;
        Assert.Equal("read", tokens.GetProperty("scope").GetString());

        var tools = await ResultOfAsync(await McpAsync(access, "tools/list", new { }));
        Assert.Contains(tools.GetProperty("tools").EnumerateArray(), tool => tool.GetProperty("name").GetString() == "propose_movie");
        var watchlist = ToolPayload(await ResultOfAsync(await McpAsync(access, "tools/call", new { name = "get_my_watchlist", arguments = new { } })));
        Assert.Equal(0, watchlist.GetProperty("total").GetInt64());

        var vote = await McpAsync(access, "tools/call", new { name = "vote_for_movie", arguments = new { slug = "x", movieId = "y" } });
        Assert.Equal(HttpStatusCode.Forbidden, vote.StatusCode);
        Assert.Contains("insufficient_scope", vote.Headers.WwwAuthenticate.ToString(), StringComparison.Ordinal);
    }

    [Fact]
    public async Task ConnectedClaude_FindsTheCardOfANightAndCanReadIt()
    {
        var (_, tokens) = await ConnectAsync(allowActions: true);
        var access = tokens.GetProperty("access_token").GetString()!;

        var tools = (await ResultOfAsync(await McpAsync(access, "tools/list", new { }))).GetProperty("tools").EnumerateArray().ToList();
        var night = tools.Single(tool => tool.GetProperty("name").GetString() == "get_movie_night");
        var card = night.GetProperty("_meta").GetProperty("ui").GetProperty("resourceUri").GetString()!;
        var resource = await ResultOfAsync(await McpAsync(access, "resources/read", new { uri = card }));
        var contents = Assert.Single(resource.GetProperty("contents").EnumerateArray());

        Assert.Equal("ui://movie-picker/app.html", card);
        Assert.Equal("text/html;profile=mcp-app", contents.GetProperty("mimeType").GetString());
        Assert.Contains("<script", contents.GetProperty("text").GetString(), StringComparison.Ordinal);
        Assert.Contains(tools, tool => tool.GetProperty("name").GetString() == "clear_my_vote");
    }

    [Fact]
    public async Task ConnectedClaude_ProposesAMovieInANightTheUserJoined()
    {
        var (browser, tokens) = await ConnectAsync(allowActions: true);
        var access = tokens.GetProperty("access_token").GetString()!;
        var created = await browser.PostAsJsonAsync("/api/v1/events", new { title = "Soirée Claude", date = TestDates.Upcoming, time = "20:00" });
        created.EnsureSuccessStatusCode();
        var slug = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("slug").GetString()!;

        var proposed = ToolPayload(await ResultOfAsync(await McpAsync(access, "tools/call",
            new { name = "propose_movie", arguments = new { slug, tmdbId = 27205 } })));
        var night = ToolPayload(await ResultOfAsync(await McpAsync(access, "tools/call",
            new { name = "get_movie_night", arguments = new { slug } })));

        Assert.Contains("proposed", proposed.GetProperty("message").GetString(), StringComparison.Ordinal);
        Assert.True(night.GetProperty("iJoined").GetBoolean());
        Assert.Equal(27205, Assert.Single(night.GetProperty("movies").EnumerateArray()).GetProperty("tmdbId").GetInt32());
    }

    [Fact]
    public async Task ConnectedClaude_CreatesANightThenDrawsItsWinner()
    {
        var (_, tokens) = await ConnectAsync(allowActions: true);
        var access = tokens.GetProperty("access_token").GetString()!;

        var created = ToolPayload(await ResultOfAsync(await McpAsync(access, "tools/call",
            new { name = "create_movie_night", arguments = new { title = "Soirée Claude", date = TestDates.Upcoming, time = "21:00" } })));
        var slug = created.GetProperty("slug").GetString()!;
        await ResultOfAsync(await McpAsync(access, "tools/call", new { name = "propose_movie", arguments = new { slug, tmdbId = 27205 } }));
        var drawn = ToolPayload(await ResultOfAsync(await McpAsync(access, "tools/call",
            new { name = "draw_winner", arguments = new { slug } })));

        Assert.True(created.GetProperty("iAmHost").GetBoolean());
        Assert.Empty(created.GetProperty("movies").EnumerateArray());
        var winner = Assert.Single(drawn.GetProperty("movies").EnumerateArray());
        Assert.True(winner.GetProperty("winner").GetBoolean());
        Assert.Equal("draw", winner.GetProperty("wonBy").GetString());
        Assert.Equal(1, drawn.GetProperty("drawPool").GetInt32());
    }

    [Fact]
    public async Task Refresh_RotatesAndAReplayDisconnectsTheAssistant()
    {
        var (browser, tokens) = await ConnectAsync(allowActions: true);
        var refresh = tokens.GetProperty("refresh_token").GetString()!;

        var rotated = await TokenAsync(("grant_type", "refresh_token"), ("refresh_token", refresh), ("client_id", ClientId));
        var replay = await TokenAsync(("grant_type", "refresh_token"), ("refresh_token", refresh), ("client_id", ClientId));

        Assert.StartsWith("mprt_", rotated.GetProperty("refresh_token").GetString(), StringComparison.Ordinal);
        Assert.Equal("invalid_grant", replay.GetProperty("error").GetString());
        var list = await browser.GetFromJsonAsync<JsonElement>("/api/v1/users/me/assistant-connections");
        Assert.Empty(list.GetProperty("items").EnumerateArray());
    }

    [Fact]
    public async Task Settings_ListAndRevokeTheConnection()
    {
        var (browser, tokens) = await ConnectAsync(allowActions: true);
        var access = tokens.GetProperty("access_token").GetString()!;
        var list = await browser.GetFromJsonAsync<JsonElement>("/api/v1/users/me/assistant-connections");
        var item = Assert.Single(list.GetProperty("items").EnumerateArray());
        Assert.True(item.GetProperty("canAct").GetBoolean());

        var revoked = await browser.DeleteAsync($"/api/v1/users/me/assistant-connections/{item.GetProperty("id").GetString()}");

        Assert.Equal(HttpStatusCode.NoContent, revoked.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await McpAsync(access, "tools/list", new { })).StatusCode);
    }
}
