using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Assistants;

namespace MoviePicker.Api.Infrastructure.Assistants;

public sealed class AllowListedAssistantClientRegistry(
    IHttpClientFactory httpClients,
    IMemoryCache cache,
    ILogger<AllowListedAssistantClientRegistry> logger) : IAssistantClientRegistry
{
    public const string HttpClientName = "assistant-client-metadata";
    public const string ClaudeCodeClientId = "https://claude.ai/oauth/claude-code-client-metadata";

    private const int MaxDocumentBytes = 16 * 1024;
    private static readonly string[] ClaudeHosts = ["claude.ai", "claude.com"];
    private const string ChatGptHost = "chatgpt.com";
    private static readonly TimeSpan KnownClientLifetime = TimeSpan.FromHours(1);
    private static readonly TimeSpan UnknownClientLifetime = TimeSpan.FromMinutes(1);

    public async Task<AssistantClient?> ResolveAsync(string clientId, CancellationToken ct = default)
    {
        if (!IsAllowedClientId(clientId, out var clientUri))
            return null;
        var cacheKey = HttpClientName + ":" + clientId;
        if (cache.TryGetValue(cacheKey, out AssistantClient? cached))
            return cached;
        var resolved = await FetchAsync(clientUri, ct);
        cache.Set(cacheKey, resolved, resolved is null ? UnknownClientLifetime : KnownClientLifetime);
        return resolved;
    }

    public static bool IsAllowedClientId(string clientId, out Uri clientUri)
    {
        if (!Uri.TryCreate(clientId, UriKind.Absolute, out clientUri!))
            return false;
        return clientUri.Scheme == Uri.UriSchemeHttps
            && clientUri.IsDefaultPort
            && string.IsNullOrEmpty(clientUri.UserInfo)
            && string.IsNullOrEmpty(clientUri.Fragment)
            && clientUri.AbsolutePath.Length > 1
            && (IsClaude(clientUri) || IsChatGpt(clientUri));
    }

    public static AssistantClient? ReadDocument(Uri clientUri, string json)
    {
        var root = JsonElement.Parse(json);
        if (root.ValueKind != JsonValueKind.Object
            || !root.TryGetProperty("client_id", out var declaredId)
            || declaredId.ValueKind != JsonValueKind.String
            || !string.Equals(declaredId.GetString(), clientUri.OriginalString, StringComparison.Ordinal)
            || !root.TryGetProperty("redirect_uris", out var redirects)
            || redirects.ValueKind != JsonValueKind.Array)
            return null;
        var allowed = redirects.EnumerateArray()
            .Where(redirect => redirect.ValueKind == JsonValueKind.String)
            .Select(redirect => redirect.GetString()!)
            .Where(redirect => IsAcceptableRedirect(clientUri, redirect))
            .ToList();
        if (allowed.Count == 0)
            return null;
        return new AssistantClient(clientUri.OriginalString, DisplayNameOf(clientUri), allowed);
    }

    private static bool IsClaude(Uri clientUri) =>
        ClaudeHosts.Contains(clientUri.Host, StringComparer.OrdinalIgnoreCase);

    private static bool IsChatGpt(Uri clientUri) =>
        string.Equals(clientUri.Host, ChatGptHost, StringComparison.OrdinalIgnoreCase);

    private static string DisplayNameOf(Uri clientUri)
    {
        if (IsChatGpt(clientUri))
            return "ChatGPT";
        return string.Equals(clientUri.OriginalString, ClaudeCodeClientId, StringComparison.Ordinal) ? "Claude Code" : "Claude";
    }

    private static bool IsAcceptableRedirect(Uri clientUri, string redirect) =>
        (IsClaude(clientUri) && AssistantRedirectUri.IsLoopback(redirect))
        || (Uri.TryCreate(redirect, UriKind.Absolute, out var parsed)
            && parsed.Scheme == Uri.UriSchemeHttps
            && string.Equals(parsed.Authority, clientUri.Authority, StringComparison.OrdinalIgnoreCase)
            && string.IsNullOrEmpty(parsed.Fragment));

    private async Task<AssistantClient?> FetchAsync(Uri clientUri, CancellationToken ct)
    {
        try
        {
            using var response = await httpClients.CreateClient(HttpClientName)
                .GetAsync(clientUri, HttpCompletionOption.ResponseHeadersRead, ct);
            if (!response.IsSuccessStatusCode || response.Content.Headers.ContentLength > MaxDocumentBytes)
                return null;
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            var buffer = new byte[MaxDocumentBytes + 1];
            var length = 0;
            int read;
            while (length < buffer.Length && (read = await stream.ReadAsync(buffer.AsMemory(length), ct)) > 0)
                length += read;
            if (length > MaxDocumentBytes)
                return null;
            return ReadDocument(clientUri, System.Text.Encoding.UTF8.GetString(buffer, 0, length));
        }
        catch (Exception error_) when (error_ is HttpRequestException or TaskCanceledException or JsonException)
        {
            logger.LogWarning(error_, "Assistant client metadata could not be read from {ClientHost}", clientUri.Host);
            return null;
        }
    }
}
