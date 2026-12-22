using System.Net;
using System.Text;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Infrastructure.Assistants;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Assistants;

public sealed class AllowListedAssistantClientRegistryTests
{
    private const string ClaudeAi = "https://claude.ai/oauth/mcp-oauth-client-metadata";
    private const string ChatGpt = "https://chatgpt.com/oauth/client.json";

    private sealed class Server(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public int Calls { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult(respond(request));
        }
    }

    private sealed class Factory(HttpMessageHandler handler) : IHttpClientFactory
    {
        public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
    }

    private static HttpResponseMessage Json(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static string Document(string clientId, params string[] redirects) =>
        $$"""{"client_id":"{{clientId}}","client_name":"Anything","redirect_uris":[{{string.Join(',', redirects.Select(r => $"\"{r}\""))}}]}""";

    private static AllowListedAssistantClientRegistry Registry(Server server) =>
        new(new Factory(server), new MemoryCache(new MemoryCacheOptions()), NullLogger<AllowListedAssistantClientRegistry>.Instance);

    [Theory]
    [InlineData(ClaudeAi, true)]
    [InlineData("https://claude.com/oauth/client", true)]
    [InlineData("http://claude.ai/oauth/client", false)]
    [InlineData("https://claude.ai:444/oauth/client", false)]
    [InlineData("https://claude.ai/", false)]
    [InlineData("https://claude.ai.evil.example/oauth/client", false)]
    [InlineData("https://user@claude.ai/oauth/client", false)]
    [InlineData("not a url", false)]
    [InlineData(ChatGpt, true)]
    [InlineData("https://chatgpt.com/oauth/callback/abc/client.json", true)]
    [InlineData("http://chatgpt.com/oauth/client.json", false)]
    [InlineData("https://chatgpt.com.evil.example/oauth/client.json", false)]
    [InlineData("https://openai.com/oauth/client.json", false)]
    public void OnlyHttpsDocumentsOfClaudeAndChatGptAreAllowed(string clientId, bool allowed)
    {
        Assert.Equal(allowed, AllowListedAssistantClientRegistry.IsAllowedClientId(clientId, out _));
    }

    [Fact]
    public async Task Resolve_ReadsTheDocumentKeepsSafeRedirectsAndNamesTheClientItself()
    {
        var server = new Server(_ => Json(Document(ClaudeAi,
            "https://claude.ai/api/mcp/auth_callback", "https://evil.example/callback", "http://localhost/callback")));
        var registry = Registry(server);

        var client = await registry.ResolveAsync(ClaudeAi);
        await registry.ResolveAsync(ClaudeAi);

        Assert.NotNull(client);
        Assert.Equal("Claude", client.DisplayName);
        Assert.Equal(["https://claude.ai/api/mcp/auth_callback", "http://localhost/callback"], client.RedirectUris);
        Assert.Equal(1, server.Calls);
    }

    [Fact]
    public async Task Resolve_NamesClaudeCode()
    {
        var id = AllowListedAssistantClientRegistry.ClaudeCodeClientId;
        var client = await Registry(new Server(_ => Json(Document(id, "http://127.0.0.1/callback")))).ResolveAsync(id);

        Assert.Equal("Claude Code", client!.DisplayName);
    }

    [Fact]
    public async Task Resolve_NamesChatGptAndKeepsOnlyItsOwnHttpsRedirects()
    {
        var server = new Server(_ => Json(Document(ChatGpt,
            "https://chatgpt.com/connector_platform_oauth_redirect", "https://claude.ai/api/mcp/auth_callback", "http://localhost/callback")));

        var client = await Registry(server).ResolveAsync(ChatGpt);

        Assert.NotNull(client);
        Assert.Equal("ChatGPT", client.DisplayName);
        Assert.Equal(["https://chatgpt.com/connector_platform_oauth_redirect"], client.RedirectUris);
    }

    [Theory]
    [InlineData("""{"client_id":"https://claude.ai/other","redirect_uris":["https://claude.ai/cb"]}""")]
    [InlineData("""{"client_id":"https://claude.ai/oauth/mcp-oauth-client-metadata","redirect_uris":["https://evil.example/cb"]}""")]
    [InlineData("""{"client_id":"https://claude.ai/oauth/mcp-oauth-client-metadata"}""")]
    [InlineData("""["not","an","object"]""")]
    [InlineData("not json")]
    public async Task Resolve_RefusesADocumentThatDoesNotDescribeTheClient(string body)
    {
        Assert.Null(await Registry(new Server(_ => Json(body))).ResolveAsync(ClaudeAi));
    }

    [Fact]
    public async Task Resolve_RefusesAnOversizedOrMissingDocumentAndNeverFetchesOtherHosts()
    {
        var huge = new Server(_ => Json(Document(ClaudeAi, "https://claude.ai/cb") + new string(' ', 20_000)));
        var missing = new Server(_ => new HttpResponseMessage(HttpStatusCode.NotFound));
        var failing = new Server(_ => throw new HttpRequestException("down"));
        var never = new Server(_ => Json("{}"));

        Assert.Null(await Registry(huge).ResolveAsync(ClaudeAi));
        Assert.Null(await Registry(missing).ResolveAsync(ClaudeAi));
        Assert.Null(await Registry(failing).ResolveAsync(ClaudeAi));
        Assert.Null(await Registry(never).ResolveAsync("https://evil.example/c.json"));
        Assert.Equal(0, never.Calls);
    }
}
