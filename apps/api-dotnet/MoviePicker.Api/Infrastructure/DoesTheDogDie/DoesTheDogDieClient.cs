using System.Globalization;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;

namespace MoviePicker.Api.Infrastructure.DoesTheDogDie;

public sealed class DoesTheDogDieClient : ITriggerWarningSource
{
    private const string ApiKeyHeader = "X-API-KEY";
    private const string ItemsPath = "api/v3/items";
    private const string QuotaSubject = "outbound";
    private const string MinuteQuotaScope = "does-the-dog-die-minute";
    private const string DayQuotaScope = "does-the-dog-die-day";
    private const int CallsPerMinute = 25;
    private const int CallsPerDay = 160;

    public static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(5);

    private readonly HttpClient _http;
    private readonly MoviePickerOptions _options;
    private readonly ISharedQuota _quota;
    private readonly ILogger<DoesTheDogDieClient> _logger;

    public DoesTheDogDieClient(
        HttpClient http,
        IOptions<MoviePickerOptions> options,
        ISharedQuota quota,
        ILogger<DoesTheDogDieClient> logger)
    {
        _http = http;
        _options = options.Value;
        _quota = quota;
        _logger = logger;
    }

    public async Task<IReadOnlyList<TriggerWarning>?> FindAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(_options.DoesTheDogDieApiKey))
            return null;

        try
        {
            using var search = await GetJsonAsync($"{ItemsPath}?tmdb={tmdbId.ToString(CultureInfo.InvariantCulture)}", ct);
            if (search is null)
                return null;
            if (FindItemId(search.RootElement, mediaType) is not { } itemId)
                return [];

            using var item = await GetJsonAsync($"{ItemsPath}/{itemId.ToString(CultureInfo.InvariantCulture)}", ct);
            return item is null ? null : TriggerWarningClassifier.Classify(ReadTopicVotes(item.RootElement));
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
            _logger.LogWarning(ex, "DoesTheDogDie lookup failed for {MediaType} {TmdbId}", mediaType, tmdbId);
            return null;
        }
    }

    private async Task<JsonDocument?> GetJsonAsync(string path, CancellationToken ct)
    {
        if (!await WithinQuotaAsync(ct))
        {
            _logger.LogWarning("DoesTheDogDie quota spent, lookup skipped");
            return null;
        }

        using var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.Add(ApiKeyHeader, _options.DoesTheDogDieApiKey);
        using var response = await _http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException($"DoesTheDogDie answered {(int)response.StatusCode}", null, response.StatusCode);
        await using var stream = await response.Content.ReadAsStreamAsync(ct);
        return await JsonDocument.ParseAsync(stream, cancellationToken: ct);
    }

    private async Task<bool> WithinQuotaAsync(CancellationToken ct) =>
        await _quota.TryConsumeAsync(MinuteQuotaScope, QuotaSubject, CallsPerMinute, TimeSpan.FromMinutes(1), ct)
        && await _quota.TryConsumeAsync(DayQuotaScope, QuotaSubject, CallsPerDay, TimeSpan.FromDays(1), ct);

    private static int? FindItemId(JsonElement results, MovieMediaType mediaType)
    {
        if (results.ValueKind != JsonValueKind.Array)
            return null;
        var expectedType = mediaType == MovieMediaType.Tv ? "TV" : "Movie";
        foreach (var item in results.EnumerateArray())
        {
            if (item.ValueKind == JsonValueKind.Object
                && item.TryGetProperty("itemTypeName", out var type)
                && type.ValueKind == JsonValueKind.String
                && string.Equals(type.GetString(), expectedType, StringComparison.OrdinalIgnoreCase)
                && ReadInt(item, "id") is { } id)
                return id;
        }
        return null;
    }

    private static List<TopicVotes> ReadTopicVotes(JsonElement item)
    {
        if (item.ValueKind != JsonValueKind.Object
            || !item.TryGetProperty("topicItemStats", out var stats)
            || stats.ValueKind != JsonValueKind.Array)
            return [];
        return stats.EnumerateArray()
            .Where(stat => stat.ValueKind == JsonValueKind.Object)
            .Select(stat => ReadInt(stat, "topicId") is { } topicId
                ? new TopicVotes(topicId, ReadInt(stat, "yesSum") ?? 0, ReadInt(stat, "noSum") ?? 0)
                : null)
            .OfType<TopicVotes>()
            .ToList();
    }

    private static int? ReadInt(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number)
            ? number
            : null;
}
