using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public sealed partial class LetterboxdRatingClient : ILetterboxdRatingSource
{
    private const string MinuteQuotaScope = "letterboxd-rating-minute";
    private const string DayQuotaScope = "letterboxd-rating-day";
    private const int LookupsPerMinute = 60;
    private const int LookupsPerDay = 600;
    private const double LowestRating = 0.5;
    private const double HighestRating = 5;

    private readonly HttpClient _http;
    private readonly ISharedQuota _quota;
    private readonly ILogger<LetterboxdRatingClient> _logger;

    public LetterboxdRatingClient(HttpClient http, ISharedQuota quota, ILogger<LetterboxdRatingClient> logger)
    {
        _http = http;
        _quota = quota;
        _logger = logger;
    }

    public static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(5);

    public static void ConfigureHttpClient(HttpClient client)
    {
        client.DefaultRequestHeaders.UserAgent.ParseAdd("MoviePicker-Api/1.0");
    }

    public async Task<LetterboxdRatingLookup> FindAsync(LetterboxdRatedFilm film, CancellationToken ct = default)
    {
        try
        {
            return await LookUpAsync(film, ct);
        }
        catch (HttpRequestException ex)
        {
            _logger.LogWarning(ex, "Letterboxd rating lookup failed for {TmdbId}", film.TmdbId);
            return LetterboxdRatingLookup.Unavailable;
        }
        catch (TaskCanceledException ex) when (!ct.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Letterboxd rating lookup timed out for {TmdbId}", film.TmdbId);
            return LetterboxdRatingLookup.Unavailable;
        }
        catch (Exception ex) when (ex is InvalidDataException or RegexMatchTimeoutException)
        {
            _logger.LogWarning(ex, "Letterboxd rating page of {TmdbId} could not be read", film.TmdbId);
            return LetterboxdRatingLookup.Unavailable;
        }
    }

    private async Task<LetterboxdRatingLookup> LookUpAsync(LetterboxdRatedFilm film, CancellationToken ct)
    {
        foreach (var slug in LetterboxdFilmSlugs.LikelyFor(film))
        {
            var page = await ReadPageAsync(new Uri(LetterboxdSite.Root, $"film/{slug}/"), film.TmdbId, ct);
            if (page is null)
                return LetterboxdRatingLookup.Unavailable;
            if (!IsPageOf(film.TmdbId, page.Html))
                continue;

            var lookup = LookupIn(page.Html, page.Address.AbsoluteUri);
            if (!lookup.IsAnswered)
                _logger.LogWarning("Letterboxd film page of {TmdbId} carries no readable structured data", film.TmdbId);
            return lookup;
        }
        return LetterboxdRatingLookup.NotRated;
    }

    private async Task<FilmPage?> ReadPageAsync(Uri address, int tmdbId, CancellationToken ct)
    {
        using var answer = await GetWithinQuotaAsync(address, tmdbId, ct);
        if (answer is null)
            return null;
        if (!LetterboxdSite.IsRedirect(answer.StatusCode))
            return await PageInAsync(answer, address, tmdbId, ct);
        if (LetterboxdSite.FilmPageOf(address, answer.Headers.Location) is not { } moved)
            return new FilmPage(address, string.Empty);

        using var film = await GetWithinQuotaAsync(moved, tmdbId, ct);
        return film is null ? null : await PageInAsync(film, moved, tmdbId, ct);
    }

    private async Task<HttpResponseMessage?> GetWithinQuotaAsync(Uri address, int tmdbId, CancellationToken ct)
    {
        if (await WithinQuotaAsync(ct))
            return await _http.GetAsync(address, ct);

        _logger.LogWarning("Letterboxd rating quota spent, lookup of {TmdbId} skipped", tmdbId);
        return null;
    }

    private async Task<FilmPage?> PageInAsync(HttpResponseMessage answer, Uri address, int tmdbId, CancellationToken ct)
    {
        if (answer.StatusCode == HttpStatusCode.OK)
            return new FilmPage(address, await answer.Content.ReadAsStringAsync(ct));
        if (answer.StatusCode == HttpStatusCode.NotFound)
            return new FilmPage(address, string.Empty);

        _logger.LogWarning("Letterboxd answered {Status} to the rating lookup of {TmdbId}", (int)answer.StatusCode, tmdbId);
        return null;
    }

    private static bool IsPageOf(int tmdbId, string html) =>
        TmdbMovieLink().Matches(html).Any(link =>
            link.Groups["id"].ValueSpan.SequenceEqual(tmdbId.ToString(CultureInfo.InvariantCulture)));

    private static LetterboxdRatingLookup LookupIn(string html, string filmUrl)
    {
        var readable = false;
        foreach (Match block in StructuredData().Matches(html))
        {
            var (parsed, rating) = AggregateRatingIn(block.Groups["json"].Value);
            readable |= parsed;
            if (rating is var (average, count))
                return LetterboxdRatingLookup.Found(new LetterboxdRating(average, count, filmUrl));
        }
        return readable ? LetterboxdRatingLookup.NotRated : LetterboxdRatingLookup.Unavailable;
    }

    private static (bool Parsed, (double Average, int Count)? Rating) AggregateRatingIn(string block)
    {
        var json = block.Replace("/* <![CDATA[ */", string.Empty, StringComparison.Ordinal)
            .Replace("/* ]]> */", string.Empty, StringComparison.Ordinal);
        try
        {
            using var document = JsonDocument.Parse(json);
            if (document.RootElement.ValueKind != JsonValueKind.Object)
                return (false, null);
            return document.RootElement.TryGetProperty("aggregateRating", out var aggregate)
                ? (true, Plausible(aggregate))
                : (true, null);
        }
        catch (JsonException)
        {
            return (false, null);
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
        await _quota.TryConsumeAsync(MinuteQuotaScope, LetterboxdSite.QuotaSubject, LookupsPerMinute, TimeSpan.FromMinutes(1), ct)
        && await _quota.TryConsumeAsync(DayQuotaScope, LetterboxdSite.QuotaSubject, LookupsPerDay, TimeSpan.FromDays(1), ct);

    [GeneratedRegex(@"themoviedb\.org/movie/(?<id>[0-9]+)", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex TmdbMovieLink();

    [GeneratedRegex("""<script type="application/ld\+json">(?<json>.*?)</script>""", RegexOptions.Singleline | RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex StructuredData();

    private sealed record FilmPage(Uri Address, string Html);
}
