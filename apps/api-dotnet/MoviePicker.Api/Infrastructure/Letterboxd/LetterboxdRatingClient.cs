using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public sealed partial class LetterboxdRatingClient : ILetterboxdRatingSource
{
    private const string SiteHost = "letterboxd.com";
    private const string QuotaSubject = "outbound";
    private const string MinuteQuotaScope = "letterboxd-rating-minute";
    private const string DayQuotaScope = "letterboxd-rating-day";
    private const int LookupsPerMinute = 30;
    private const int LookupsPerDay = 600;
    private const double LowestRating = 0.5;
    private const double HighestRating = 5;

    private static readonly Uri SiteRoot = new($"https://{SiteHost}/");

    private readonly HttpClient _http;
    private readonly ISharedQuota _quota;
    private readonly ILogger<LetterboxdRatingClient> _logger;

    public LetterboxdRatingClient(HttpClient http, ISharedQuota quota, ILogger<LetterboxdRatingClient> logger)
    {
        _http = http;
        _quota = quota;
        _logger = logger;
    }

    public static void ConfigureHttpClient(HttpClient client)
    {
        client.Timeout = TimeSpan.FromSeconds(5);
        client.DefaultRequestHeaders.UserAgent.ParseAdd("MoviePicker-Api/1.0");
    }

    public async Task<LetterboxdRatingLookup> FindAsync(int tmdbId, CancellationToken ct = default)
    {
        if (!await WithinQuotaAsync(ct))
        {
            _logger.LogWarning("Letterboxd rating quota spent, lookup of {TmdbId} skipped", tmdbId);
            return LetterboxdRatingLookup.Unavailable;
        }

        try
        {
            return await LookUpAsync(tmdbId, ct);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "Letterboxd rating lookup failed for {TmdbId}", tmdbId);
            return LetterboxdRatingLookup.Unavailable;
        }
        catch (TaskCanceledException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Letterboxd rating lookup timed out for {TmdbId}", tmdbId);
            return LetterboxdRatingLookup.Unavailable;
        }
    }

    private async Task<LetterboxdRatingLookup> LookUpAsync(int tmdbId, CancellationToken ct)
    {
        var lookupUri = new Uri(SiteRoot, $"tmdb/{tmdbId.ToString(CultureInfo.InvariantCulture)}/");
        using var lookup = await _http.GetAsync(lookupUri, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!IsRedirect(lookup.StatusCode))
            return AnswerWithoutPage(lookup.StatusCode, tmdbId);
        if (FilmPageOf(lookupUri, lookup.Headers.Location) is not { } filmUri)
            return LetterboxdRatingLookup.NotRated;

        using var film = await _http.GetAsync(filmUri, HttpCompletionOption.ResponseHeadersRead, ct);
        if (film.StatusCode != HttpStatusCode.OK)
            return AnswerWithoutPage(film.StatusCode, tmdbId);

        var html = await film.Content.ReadAsStringAsync(ct);
        return RatingIn(html, filmUri.AbsoluteUri) is { } rating
            ? LetterboxdRatingLookup.Found(rating)
            : LetterboxdRatingLookup.NotRated;
    }

    private LetterboxdRatingLookup AnswerWithoutPage(HttpStatusCode status, int tmdbId)
    {
        if (status is HttpStatusCode.OK or HttpStatusCode.NotFound)
            return LetterboxdRatingLookup.NotRated;

        _logger.LogWarning("Letterboxd answered {Status} to the rating lookup of {TmdbId}", (int)status, tmdbId);
        return LetterboxdRatingLookup.Unavailable;
    }

    private static bool IsRedirect(HttpStatusCode status) =>
        status is HttpStatusCode.MovedPermanently
            or HttpStatusCode.Found
            or HttpStatusCode.SeeOther
            or HttpStatusCode.TemporaryRedirect
            or HttpStatusCode.PermanentRedirect;

    private static Uri? FilmPageOf(Uri lookupUri, Uri? location)
    {
        if (location is null)
            return null;
        var target = location.IsAbsoluteUri ? location : new Uri(lookupUri, location);
        return target.Scheme == Uri.UriSchemeHttps
            && string.Equals(target.Host, SiteHost, StringComparison.OrdinalIgnoreCase)
            && FilmPath().IsMatch(target.AbsolutePath)
            && string.IsNullOrEmpty(target.Query)
                ? new Uri(SiteRoot, target.AbsolutePath)
                : null;
    }

    private static LetterboxdRating? RatingIn(string html, string filmUrl)
    {
        foreach (Match block in StructuredData().Matches(html))
        {
            if (AggregateRatingIn(block.Groups["json"].Value) is var (average, count))
                return new LetterboxdRating(average, count, filmUrl);
        }
        return null;
    }

    private static (double Average, int Count)? AggregateRatingIn(string block)
    {
        var json = block.Replace("/* <![CDATA[ */", string.Empty, StringComparison.Ordinal)
            .Replace("/* ]]> */", string.Empty, StringComparison.Ordinal);
        try
        {
            using var document = JsonDocument.Parse(json);
            return document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("aggregateRating", out var aggregate)
                    ? Plausible(aggregate)
                    : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private static (double Average, int Count)? Plausible(JsonElement aggregate)
    {
        if (aggregate.ValueKind != JsonValueKind.Object
            || !aggregate.TryGetProperty("ratingValue", out var value)
            || value.ValueKind != JsonValueKind.Number
            || !aggregate.TryGetProperty("ratingCount", out var count)
            || count.ValueKind != JsonValueKind.Number)
            return null;

        var average = value.GetDouble();
        return average is >= LowestRating and <= HighestRating && count.TryGetInt32(out var ratings) && ratings > 0
            ? (average, ratings)
            : null;
    }

    private async Task<bool> WithinQuotaAsync(CancellationToken ct) =>
        await _quota.TryConsumeAsync(MinuteQuotaScope, QuotaSubject, LookupsPerMinute, TimeSpan.FromMinutes(1), ct)
        && await _quota.TryConsumeAsync(DayQuotaScope, QuotaSubject, LookupsPerDay, TimeSpan.FromDays(1), ct);

    [GeneratedRegex("^/film/[a-z0-9-]+/$", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex FilmPath();

    [GeneratedRegex("""<script type="application/ld\+json">(?<json>.*?)</script>""", RegexOptions.Singleline | RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex StructuredData();
}
