using System.Globalization;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Tmdb;

public sealed partial class TmdbMovieSearch
{
    private static string BuildDiscoverUrl(TmdbDiscoveryCriteria criteria, int page, CatalogLanguage language)
    {
        var sortBy = string.IsNullOrWhiteSpace(criteria.SortBy) ? "popularity.desc" : criteria.SortBy.Trim();
        var url = new StringBuilder($"{ApiBase}/discover/movie?language={language.TmdbCode()}")
            .Append($"&sort_by={Uri.EscapeDataString(sortBy)}&page={page}");
        AppendGenreFilters(url, criteria);
        AppendReleaseFilters(url, criteria);
        AppendCatalogFilters(url, criteria);
        return url.ToString();
    }

    private static void AppendGenreFilters(StringBuilder url, TmdbDiscoveryCriteria criteria)
    {
        if (criteria.GenreIds?.Count > 0)
            url.Append($"&with_genres={string.Join(criteria.AnyOfTheGenres ? "|" : ",", criteria.GenreIds)}");
        if (criteria.WithoutGenreIds?.Count > 0)
            url.Append($"&without_genres={string.Join(",", criteria.WithoutGenreIds)}");
        if (criteria.KeywordIds?.Count > 0)
            url.Append($"&with_keywords={string.Join("|", criteria.KeywordIds)}");
    }

    private static void AppendReleaseFilters(StringBuilder url, TmdbDiscoveryCriteria criteria)
    {
        if (EarliestReleaseDate(criteria) is { } releasedFrom)
            url.Append($"&primary_release_date.gte={releasedFrom.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}");
        if (LatestReleaseDate(criteria) is { } releasedTo)
            url.Append($"&primary_release_date.lte={releasedTo.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}");
        if (criteria.VoteMin.HasValue)
            url.Append($"&vote_average.gte={criteria.VoteMin.Value.ToString("F1", CultureInfo.InvariantCulture)}");
        if (!string.IsNullOrWhiteSpace(criteria.OriginalLanguage))
            url.Append($"&with_original_language={Uri.EscapeDataString(criteria.OriginalLanguage.Trim())}");
        if (criteria.RuntimeMin.HasValue)
            url.Append($"&with_runtime.gte={criteria.RuntimeMin.Value}");
        if (criteria.RuntimeMax.HasValue)
            url.Append($"&with_runtime.lte={criteria.RuntimeMax.Value}");
    }

    private static void AppendCatalogFilters(StringBuilder url, TmdbDiscoveryCriteria criteria)
    {
        if (criteria.CompanyIds?.Count > 0)
            url.Append($"&with_companies={string.Join("|", criteria.CompanyIds)}");
        if (criteria.VoteCountMin.HasValue)
            url.Append($"&vote_count.gte={criteria.VoteCountMin.Value}");
        if (criteria.WatchProviderIds?.Count > 0 && !string.IsNullOrWhiteSpace(criteria.WatchRegion))
        {
            url.Append($"&with_watch_providers={string.Join("|", criteria.WatchProviderIds)}");
            url.Append($"&watch_region={Uri.EscapeDataString(criteria.WatchRegion.Trim())}");
            if (criteria.SubscriptionOnly)
                url.Append("&with_watch_monetization_types=flatrate");
        }
    }

    private static DateOnly? EarliestReleaseDate(TmdbDiscoveryCriteria criteria)
    {
        DateOnly? yearStart = criteria.YearFrom is int year ? new DateOnly(year, 1, 1) : null;
        if (criteria.ReleasedFrom is not { } releasedFrom)
            return yearStart;
        return yearStart is { } start && start > releasedFrom ? start : releasedFrom;
    }

    private static DateOnly? LatestReleaseDate(TmdbDiscoveryCriteria criteria)
    {
        DateOnly? yearEnd = criteria.YearTo is int year ? new DateOnly(year, 12, 31) : null;
        if (criteria.ReleasedTo is not { } releasedTo)
            return yearEnd;
        return yearEnd is { } end && end < releasedTo ? end : releasedTo;
    }

    public Task<IReadOnlyList<TmdbSearchItem>> DiscoverMoviesAsync(
        TmdbDiscoveryCriteria criteria,
        int pages,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        RequireCredentials();
        return FetchPagesAsync(page => BuildDiscoverUrl(criteria, page, language), pages, MovieMediaType.Movie, ct);
    }

    public Task<IReadOnlyList<TmdbSearchItem>> GetTrendingMoviesAsync(
        int pages,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        RequireCredentials();
        return FetchPagesAsync(
            page => $"{ApiBase}/trending/movie/week?language={language.TmdbCode()}&page={page}",
            pages,
            MovieMediaType.Movie,
            ct);
    }

    public Task<IReadOnlyList<TmdbSearchItem>> GetNowPlayingMoviesAsync(
        string region,
        int pages,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        RequireCredentials();
        var r = WatchRegion.Of(region);
        return FetchPagesAsync(
            page => $"{ApiBase}/movie/now_playing?language={language.TmdbCode()}&region={r}&page={page}",
            pages,
            MovieMediaType.Movie,
            ct);
    }

    public async Task<IReadOnlyList<TmdbSearchItem>> GetRecommendationsAsync(
        int tmdbId,
        MovieMediaType mediaType,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        RequireCredentials();
        var typeSegment = MediaTypeSegment(mediaType);
        try
        {
            return await FetchPagesAsync(
                page => $"{ApiBase}/{typeSegment}/{tmdbId}/recommendations?language={language.TmdbCode()}&page={page}",
                2,
                mediaType,
                ct).ConfigureAwait(false);
        }
        catch (HttpRequestException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return [];
        }
    }

    public async Task<TmdbCollectionSummary?> GetCollectionAsync(
        int collectionId,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        var root = await FetchCollectionRootAsync(collectionId, language, ct).ConfigureAwait(false);
        if (root is null)
            return null;

        using var doc = root;
        var element = doc.RootElement;
        var name = element.TryGetProperty("name", out var nameEl) && nameEl.ValueKind == JsonValueKind.String
            ? nameEl.GetString() ?? string.Empty
            : string.Empty;
        if (string.IsNullOrEmpty(name))
            return null;

        var overview = element.TryGetProperty("overview", out var overviewEl) && overviewEl.ValueKind == JsonValueKind.String
            ? overviewEl.GetString()
            : null;
        var parts = element.TryGetProperty("parts", out var partsEl) && partsEl.ValueKind == JsonValueKind.Array
            ? PartsInReleaseOrder(partsEl)
            : [];

        return new TmdbCollectionSummary(
            collectionId,
            name,
            overview,
            ReadPosterUrl(element),
            parts.Count,
            [.. parts.Select(ReadPosterUrl).OfType<string>()],
            [.. parts.Select(ReadId).OfType<int>()]);
    }

    private static List<JsonElement> PartsInReleaseOrder(JsonElement parts) =>
        parts.EnumerateArray()
            .Select(part => (Part: part, ReleaseDate: ReadStringProp(part, "release_date") ?? string.Empty))
            .OrderBy(part => part.ReleaseDate.Length == 0)
            .ThenBy(part => part.ReleaseDate, StringComparer.Ordinal)
            .Select(part => part.Part)
            .ToList();

    public async Task<IReadOnlyList<TmdbSearchItem>> GetCollectionMoviesAsync(
        int collectionId,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        var root = await FetchCollectionRootAsync(collectionId, language, ct).ConfigureAwait(false);
        if (root is null)
            return [];

        using var doc = root;
        if (!doc.RootElement.TryGetProperty("parts", out var parts) || parts.ValueKind != JsonValueKind.Array)
            return [];

        var list = new List<TmdbSearchItem>();
        foreach (var item in parts.EnumerateArray())
        {
            var mapped = MapListItem(item, MovieMediaType.Movie);
            if (mapped is not null)
                list.Add(mapped);
        }
        return list;
    }

    public async Task<IReadOnlyList<TmdbSearchItem>> GetDirectedMoviesAsync(
        int personId,
        CatalogLanguage language,
        CancellationToken ct = default)
    {
        RequireCredentials();
        var url = $"{ApiBase}/person/{personId}/movie_credits?language={language.TmdbCode()}";

        using var res = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        if (res.StatusCode == System.Net.HttpStatusCode.NotFound)
            return [];
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);
        if (ReadArray(doc.RootElement, "crew") is not { } crew)
            return [];

        return crew.EnumerateArray()
            .Where(credit => credit.ValueKind == JsonValueKind.Object
                && IsDirectingCredit(credit)
                && ReadId(credit) is not null
                && ReadText(credit, "poster_path") is not null)
            .Select(credit => (VoteCount: ReadVoteCount(credit) ?? 0, Item: MapListItem(credit, MovieMediaType.Movie)))
            .Where(entry => entry.Item is not null)
            .DistinctBy(entry => entry.Item!.Id)
            .OrderByDescending(entry => entry.VoteCount)
            .Take(MaxResults)
            .Select(entry => entry.Item!)
            .ToList();
    }

    private async Task<JsonDocument?> FetchCollectionRootAsync(int collectionId, CatalogLanguage language, CancellationToken ct)
    {
        RequireCredentials();
        var url = $"{ApiBase}/collection/{collectionId}?language={language.TmdbCode()}";

        using var res = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        if (res.StatusCode == System.Net.HttpStatusCode.NotFound)
            return null;
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        return await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);
    }


    private async Task<IReadOnlyList<TmdbSearchItem>> FetchPagesAsync(
        Func<int, string> urlForPage,
        int pages,
        MovieMediaType mediaType,
        CancellationToken ct)
    {
        var pageCount = Math.Clamp(pages, 1, 10);
        var seen = new HashSet<int>();
        var list = new List<TmdbSearchItem>();

        for (var page = 1; page <= pageCount; page++)
        {
            var items = await FetchPageAsync(urlForPage(page), mediaType, ct).ConfigureAwait(false);
            if (items.Count == 0)
                break;
            foreach (var item in items)
            {
                if (seen.Add(item.Id))
                    list.Add(item);
            }
        }

        return list;
    }

    private async Task<List<TmdbSearchItem>> FetchPageAsync(string url, MovieMediaType mediaType, CancellationToken ct)
    {
        using var res = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        res.EnsureSuccessStatusCode();

        await using var stream = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);
        if (!doc.RootElement.TryGetProperty(ResultsProperty, out var results) || results.ValueKind != JsonValueKind.Array)
            return [];

        var list = new List<TmdbSearchItem>();
        foreach (var item in results.EnumerateArray())
        {
            var mapped = MapListItem(item, mediaType);
            if (mapped is not null)
                list.Add(mapped);
        }
        return list;
    }

    private static TmdbSearchItem? MapListItem(JsonElement item, MovieMediaType mediaType)
    {
        var id = item.GetProperty("id").GetInt32();
        var title = ReadTitle(item, mediaType);
        if (string.IsNullOrEmpty(title))
            return null;

        var year = ReadYear(item, mediaType);
        var posterPath = ReadPosterUrl(item);
        var voteAverage = ReadVoteAverage(item);
        var genreIds = ReadGenreIdArray(item);
        return new TmdbSearchItem(id, mediaType, title, year, posterPath, voteAverage, GenreIds: genreIds);
    }

    private static List<int> ReadGenreIdArray(JsonElement item)
    {
        if (!item.TryGetProperty("genre_ids", out var arr) || arr.ValueKind != JsonValueKind.Array)
            return [];

        var ids = new List<int>();
        foreach (var el in arr.EnumerateArray())
        {
            if (el.ValueKind == JsonValueKind.Number)
                ids.Add(el.GetInt32());
        }
        return ids;
    }

    private static string? ReadOriginalLanguage(JsonElement item) =>
        item.TryGetProperty("original_language", out var lang) && lang.ValueKind == JsonValueKind.String
            ? lang.GetString()
            : null;
}
