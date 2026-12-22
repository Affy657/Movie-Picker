using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public sealed partial class LetterboxdTopClient : ILetterboxdTopSource
{
    public const int ListSize = LetterboxdTopRanking.Size;
    public const int FilmsPerPage = 100;

    private const string MinuteQuotaScope = "letterboxd-top-film-minute";
    private const string DayQuotaScope = "letterboxd-top-film-day";
    private const int FilmLookupsPerMinute = 120;
    private const int FilmLookupsPerDay = 1000;
    private const string MovieType = "movie";

    private static readonly Uri ListRoot = new(LetterboxdTopRanking.ListUrl);

    private readonly HttpClient _http;
    private readonly ISharedQuota _quota;
    private readonly ILogger<LetterboxdTopClient> _logger;

    public LetterboxdTopClient(HttpClient http, ISharedQuota quota, ILogger<LetterboxdTopClient> logger)
    {
        _http = http;
        _quota = quota;
        _logger = logger;
    }

    public static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(10);

    public static void ConfigureHttpClient(HttpClient client)
    {
        client.DefaultRequestHeaders.UserAgent.ParseAdd("MoviePicker-Api/1.0");
    }

    public async Task<LetterboxdTopListing?> ReadListingAsync(CancellationToken ct = default)
    {
        try
        {
            var pages = await Task.WhenAll(
                Enumerable.Range(1, ListSize / FilmsPerPage).Select(page => ReadPageAsync(page, ct)));
            return ListingOf(pages);
        }
        catch (Exception ex) when (IsReadFailure(ex, ct))
        {
            _logger.LogWarning(ex, "Letterboxd top 500 could not be read");
            return null;
        }
    }

    public async Task<LetterboxdFilmLookup> FindFilmAsync(string slug, CancellationToken ct = default)
    {
        if (!SlugShape().IsMatch(slug))
            return LetterboxdFilmLookup.NotAMovie;

        if (!await WithinQuotaAsync(ct))
        {
            _logger.LogWarning("Letterboxd film lookup quota spent, {Slug} skipped", slug);
            return LetterboxdFilmLookup.Unavailable;
        }

        try
        {
            return await LookUpAsync(slug, ct);
        }
        catch (Exception ex) when (IsReadFailure(ex, ct))
        {
            _logger.LogWarning(ex, "Letterboxd film page of {Slug} could not be read", slug);
            return LetterboxdFilmLookup.Unavailable;
        }
    }

    private async Task<LetterboxdFilmLookup> LookUpAsync(string slug, CancellationToken ct)
    {
        var filmUri = new Uri(LetterboxdSite.Root, $"film/{slug}/");
        using var response = await _http.GetAsync(filmUri, ct);
        if (!LetterboxdSite.IsRedirect(response.StatusCode))
            return await LookupOfAsync(response, slug, ct);
        if (LetterboxdSite.FilmPageOf(filmUri, response.Headers.Location) is not { } moved)
        {
            _logger.LogWarning("Letterboxd moved the film page of {Slug} outside a film page", slug);
            return LetterboxdFilmLookup.Unavailable;
        }

        using var movedResponse = await _http.GetAsync(moved, ct);
        return await LookupOfAsync(movedResponse, slug, ct);
    }

    private async Task<LetterboxdFilmLookup> LookupOfAsync(HttpResponseMessage response, string slug, CancellationToken ct)
    {
        if (response.StatusCode == HttpStatusCode.NotFound)
            return LetterboxdFilmLookup.NotAMovie;
        if (response.StatusCode != HttpStatusCode.OK)
        {
            _logger.LogWarning("Letterboxd answered {Status} to the film page of {Slug}", (int)response.StatusCode, slug);
            return LetterboxdFilmLookup.Unavailable;
        }

        return LookupIn(await response.Content.ReadAsStringAsync(ct));
    }

    private async Task<ListedPage> ReadPageAsync(int page, CancellationToken ct)
    {
        var pageUri = page == 1 ? ListRoot : new Uri(ListRoot, $"page/{page.ToString(CultureInfo.InvariantCulture)}/");
        using var response = await _http.GetAsync(pageUri, ct);
        if (response.StatusCode != HttpStatusCode.OK)
            throw new InvalidDataException($"Letterboxd answered {(int)response.StatusCode} to page {page} of the top 500");

        var html = await response.Content.ReadAsStringAsync(ct);
        var films = ListEntry().Matches(html)
            .Select(match => new LetterboxdListedFilm(
                int.Parse(match.Groups["rank"].Value, CultureInfo.InvariantCulture),
                match.Groups["slug"].Value))
            .ToList();
        return new ListedPage(UpdatedAtIn(html), films);
    }

    private LetterboxdTopListing? ListingOf(IReadOnlyList<ListedPage> pages)
    {
        var films = pages.SelectMany(page => page.Films).OrderBy(film => film.Rank).ToList();
        var complete = films.Count == ListSize
            && films.Select((film, index) => film.Rank == index + 1).All(isInPlace => isInPlace)
            && films.Select(film => film.Slug).Distinct(StringComparer.Ordinal).Count() == ListSize;
        if (!complete)
        {
            _logger.LogWarning("Letterboxd top 500 came back with {Count} films out of order or missing", films.Count);
            return null;
        }

        return new LetterboxdTopListing(pages[0].UpdatedAt, films);
    }

    private static DateTimeOffset? UpdatedAtIn(string html)
    {
        var match = UpdatedTime().Match(html);
        return match.Success
            && DateTimeOffset.TryParse(match.Groups["at"].Value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var at)
                ? at.ToUniversalTime()
                : null;
    }

    private static LetterboxdFilmLookup LookupIn(string html)
    {
        var type = TmdbType().Match(html);
        var id = TmdbId().Match(html);
        return type.Success
            && string.Equals(type.Groups["type"].Value, MovieType, StringComparison.Ordinal)
            && id.Success
            && int.TryParse(id.Groups["id"].Value, NumberStyles.None, CultureInfo.InvariantCulture, out var tmdbId)
            && tmdbId > 0
                ? LetterboxdFilmLookup.Movie(tmdbId)
                : LetterboxdFilmLookup.NotAMovie;
    }

    private async Task<bool> WithinQuotaAsync(CancellationToken ct) =>
        await _quota.TryConsumeAsync(MinuteQuotaScope, LetterboxdSite.QuotaSubject, FilmLookupsPerMinute, TimeSpan.FromMinutes(1), ct)
        && await _quota.TryConsumeAsync(DayQuotaScope, LetterboxdSite.QuotaSubject, FilmLookupsPerDay, TimeSpan.FromDays(1), ct);

    private static bool IsReadFailure(Exception ex, CancellationToken ct) =>
        ex is HttpRequestException or InvalidDataException or RegexMatchTimeoutException or FormatException or OverflowException
        || (ex is TaskCanceledException && !ct.IsCancellationRequested);

    private sealed record ListedPage(DateTimeOffset? UpdatedAt, IReadOnlyList<LetterboxdListedFilm> Films);

    [GeneratedRegex(@"^[a-z0-9-]+\z", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex SlugShape();

    [GeneratedRegex("""numbered-list-item(?:(?!numbered-list-item).)*?data-item-slug="(?<slug>[a-z0-9-]+)"(?:(?!numbered-list-item).)*?<p class="list-number">(?<rank>\d{1,4})</p>""", RegexOptions.Singleline | RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex ListEntry();

    [GeneratedRegex("""Updated\s*<time datetime="(?<at>[^"]+)""", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex UpdatedTime();

    [GeneratedRegex("""data-tmdb-type="(?<type>[a-z]+)""", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex TmdbType();

    [GeneratedRegex("""data-tmdb-id="(?<id>\d{1,9})(?!\d)""", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex TmdbId();
}
