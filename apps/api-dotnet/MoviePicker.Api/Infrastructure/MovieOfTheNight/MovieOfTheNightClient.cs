using System.Globalization;
using System.Net;
using System.Text.Json;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;

namespace MoviePicker.Api.Infrastructure.MovieOfTheNight;

public sealed class MovieOfTheNightClient : IStreamingLinkSource
{
    private const string ApiKeyHeader = "X-API-Key";
    private const string Country = "fr";
    private const string QuotaSubject = "outbound";
    private const string MinuteQuotaScope = "movie-of-the-night-minute";
    private const string DayQuotaScope = "movie-of-the-night-day";
    private const int CallsPerMinute = 10;
    private const int CallsPerDay = 30;

    public static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(5);

    private static readonly Dictionary<string, StreamingOfferKind> KindByType = new(StringComparer.Ordinal)
    {
        ["subscription"] = StreamingOfferKind.Subscription,
        ["free"] = StreamingOfferKind.Free,
        ["addon"] = StreamingOfferKind.Addon,
        ["rent"] = StreamingOfferKind.Rent,
        ["buy"] = StreamingOfferKind.Buy,
    };

    private readonly HttpClient _http;
    private readonly MoviePickerOptions _options;
    private readonly ISharedQuota _quota;
    private readonly ILogger<MovieOfTheNightClient> _logger;

    public MovieOfTheNightClient(
        HttpClient http,
        IOptions<MoviePickerOptions> options,
        ISharedQuota quota,
        ILogger<MovieOfTheNightClient> logger)
    {
        _http = http;
        _options = options.Value;
        _quota = quota;
        _logger = logger;
    }

    public async Task<IReadOnlyList<StreamingOffer>?> FindAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(_options.MovieOfTheNightApiKey))
            return null;
        if (!await WithinQuotaAsync(ct))
        {
            _logger.LogWarning("Movie of the Night quota spent, lookup skipped");
            return null;
        }

        try
        {
            var type = mediaType == MovieMediaType.Tv ? "tv" : "movie";
            using var request = new HttpRequestMessage(
                HttpMethod.Get,
                $"shows/{type}%2F{tmdbId.ToString(CultureInfo.InvariantCulture)}?country={Country}");
            request.Headers.Add(ApiKeyHeader, _options.MovieOfTheNightApiKey);
            using var response = await _http.SendAsync(request, ct);
            if (response.StatusCode == HttpStatusCode.NotFound)
                return [];
            if (!response.IsSuccessStatusCode)
                throw new HttpRequestException($"Movie of the Night answered {(int)response.StatusCode}", null, response.StatusCode);
            await using var stream = await response.Content.ReadAsStreamAsync(ct);
            using var show = await JsonDocument.ParseAsync(stream, cancellationToken: ct);
            return ReadOffers(show.RootElement);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
            _logger.LogWarning(ex, "Movie of the Night lookup failed for {MediaType} {TmdbId}", mediaType, tmdbId);
            return null;
        }
    }

    private async Task<bool> WithinQuotaAsync(CancellationToken ct) =>
        await _quota.TryConsumeAsync(MinuteQuotaScope, QuotaSubject, CallsPerMinute, TimeSpan.FromMinutes(1), ct)
        && await _quota.TryConsumeAsync(DayQuotaScope, QuotaSubject, CallsPerDay, TimeSpan.FromDays(1), ct);

    private static List<StreamingOffer> ReadOffers(JsonElement show)
    {
        if (show.ValueKind != JsonValueKind.Object
            || !show.TryGetProperty("streamingOptions", out var byCountry)
            || byCountry.ValueKind != JsonValueKind.Object
            || !byCountry.TryGetProperty(Country, out var options)
            || options.ValueKind != JsonValueKind.Array)
            return [];
        return options.EnumerateArray().Select(ReadOffer).OfType<StreamingOffer>().ToList();
    }

    private static StreamingOffer? ReadOffer(JsonElement option)
    {
        if (option.ValueKind != JsonValueKind.Object
            || ReadString(option, "type") is not { } type
            || !KindByType.TryGetValue(type, out var kind)
            || ReadString(option, "link") is not { } link
            || ReadNested(option, "service") is not { } service
            || ReadString(service, "id") is not { } serviceId)
            return null;
        var addonId = ReadNested(option, "addon") is { } addon ? ReadString(addon, "id") : null;
        return ReadNested(option, "price") is { } price
            ? new StreamingOffer(serviceId, kind, link, addonId, ReadAmount(price), ReadString(price, "currency"))
            : new StreamingOffer(serviceId, kind, link, addonId, null, null);
    }

    private static JsonElement? ReadNested(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.Object ? value : null;

    private static string? ReadString(JsonElement element, string name) =>
        element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static decimal? ReadAmount(JsonElement price)
    {
        if (!price.TryGetProperty("amount", out var amount))
            return null;
        if (amount.ValueKind == JsonValueKind.Number && amount.TryGetDecimal(out var number))
            return number;
        return amount.ValueKind == JsonValueKind.String
            && decimal.TryParse(amount.GetString(), NumberStyles.Number, CultureInfo.InvariantCulture, out var parsed)
            ? parsed
            : null;
    }
}
