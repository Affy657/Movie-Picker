using System.Collections.Concurrent;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.GetMovieShowcase;

public sealed class GetMovieShowcaseHandler : IGetMovieShowcaseHandler
{
    private readonly ITmdbMovieSearch _tmdb;
    private readonly IMovieRepository _movies;
    private readonly SharedCacheReadThrough _cache;
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;

    public GetMovieShowcaseHandler(
        ITmdbMovieSearch tmdb,
        IMovieRepository movies,
        SharedCacheReadThrough cache,
        IOptions<MoviePickerOptions> options,
        TimeProvider clock)
    {
        _tmdb = tmdb;
        _movies = movies;
        _cache = cache;
        _options = options.Value;
        _clock = clock;
    }

    public async Task<MovieShowcaseListResponse> HandleAsync(
        MovieShowcaseQuery query,
        CancellationToken ct = default)
    {
        var section = SectionRequest.From(query) with { Day = Today() };

        try
        {
            var items = await _cache.GetOrLoadCheckedAsync(
                CacheKeyFor(section),
                CacheTtl(),
                token => LoadSectionAsync(section, token),
                section.IsSharedAcrossInstances,
                ct);

            return BuildResponse(section, items);
        }
        catch (TimeoutException)
        {
            throw Errors.ShowcaseUnavailable();
        }
    }

    private string CacheKeyFor(SectionRequest section) => section.Section switch
    {
        MovieShowcaseSections.MostProposed =>
            $"{section.CacheKey}:{_options.MostProposedMinEventCount}-{_options.MostProposedMinDistinctMovies}-{MovieShowcaseCatalog.MostProposedWindowMonths}m-top{MovieShowcaseCatalog.MostProposedShownCount}",
        MovieShowcaseSections.Discover when section.Recent =>
            $"{section.CacheKey}:since-{section.Day.AddYears(-1):yyyyMMdd}",
        _ => section.CacheKey,
    };

    private DateOnly Today() => DateOnly.FromDateTime(_clock.GetUtcNow().UtcDateTime);

    public async Task<bool> RefreshAsync(MovieShowcaseQuery query, CancellationToken ct = default)
    {
        try
        {
            var section = SectionRequest.From(query) with { Day = Today() };
            if (!section.IsSharedAcrossInstances)
                return false;

            return await _cache.RefreshAsync(
                CacheKeyFor(section),
                CacheTtl(),
                token => LoadSectionAsync(section, token),
                ct);
        }
        catch (MoviePickerException)
        {
            return false;
        }
    }

    private async Task<CacheLoad<IReadOnlyList<MovieShowcaseItemResponse>>> LoadSectionAsync(
        SectionRequest section,
        CancellationToken ct)
    {
        if (section.Section == MovieShowcaseSections.MostProposed)
            return new CacheLoad<IReadOnlyList<MovieShowcaseItemResponse>>(await LoadMostProposedAsync(ct), IsComplete: true);

        RequireTmdbConfigured();

        try
        {
            var rows = section.Section == MovieShowcaseSections.Discover
                ? await FetchDiscoveryAsync(section, ct)
                : new FetchedRows(await FetchTmdbSectionAsync(section, ct), IsComplete: true);
            var load = await WithRuntimesAsync(rows.Items.Select(MapItem).ToList(), section.Language, ct);
            return rows.IsComplete ? load : load with { IsComplete = false };
        }
        catch (Exception ex) when (ex is HttpRequestException or System.Text.Json.JsonException)
        {
            throw Errors.ShowcaseUnavailable();
        }
    }

    private Task<IReadOnlyList<TmdbSearchItem>> FetchTmdbSectionAsync(SectionRequest section, CancellationToken ct)
    {
        switch (section.Section)
        {
            case MovieShowcaseSections.Provider:
                var providerCriteria = MovieShowcaseCatalog.CriteriaForProvider(
                    section.Provider,
                    _options.TmdbWatchProvidersRegion)
                    ?? throw Errors.UnknownPlatform();
                return _tmdb.DiscoverMoviesAsync(
                    providerCriteria,
                    MovieShowcaseCatalog.PagesPerSection,
                    section.Language,
                    ct);

            case MovieShowcaseSections.Recommendations:
                return _tmdb.GetRecommendationsAsync(section.SeedTmdbId ?? 0, section.SeedMediaType, section.Language, ct);

            case MovieShowcaseSections.NowPlaying:
                return _tmdb.GetNowPlayingMoviesAsync(
                    _options.TmdbWatchProvidersRegion,
                    MovieShowcaseCatalog.PagesPerSection,
                    section.Language,
                    ct);

            case MovieShowcaseSections.Collection:
                return _tmdb.GetCollectionMoviesAsync(section.CollectionId ?? 0, section.Language, ct);

            case MovieShowcaseSections.Director:
                return _tmdb.GetDirectedMoviesAsync(section.PersonId ?? 0, section.Language, ct);

            case MovieShowcaseSections.Theme:
                return FetchThemeAsync(section, ct);

            default:
                if (section.GenreIds.Count == 0)
                    return _tmdb.GetTrendingMoviesAsync(MovieShowcaseCatalog.PagesPerSection, section.Language, ct);
                return _tmdb.DiscoverMoviesAsync(
                    new TmdbDiscoveryCriteria(GenreIds: section.GenreIds),
                    MovieShowcaseCatalog.PagesPerSection,
                    section.Language,
                    ct);
        }
    }

    private Task<IReadOnlyList<TmdbSearchItem>> FetchThemeAsync(SectionRequest section, CancellationToken ct)
    {
        if (MovieShowcaseCatalog.HandPickedMoviesForTheme(section.Theme) is { } tmdbIds)
            return FetchHandPickedAsync(tmdbIds, section.Language, ct);

        var criteria = MovieShowcaseCatalog.CriteriaForTheme(section.Theme)
            ?? throw Errors.UnknownTheme();
        return _tmdb.DiscoverMoviesAsync(criteria, MovieShowcaseCatalog.PagesPerSection, section.Language, ct);
    }

    private sealed record FetchedRows(IReadOnlyList<TmdbSearchItem> Items, bool IsComplete);

    private async Task<FetchedRows> FetchDiscoveryAsync(SectionRequest section, CancellationToken ct)
    {
        if (MovieShowcaseCatalog.HandPickedMoviesForTheme(section.Theme) is { } tmdbIds)
            return section.Recent
                ? new FetchedRows([], IsComplete: true)
                : await FetchHandPickedDiscoveryAsync(section, tmdbIds, ct);

        var criteria = MovieShowcaseCatalog.CriteriaForDiscovery(
            section.Filters,
            _options.TmdbWatchProvidersRegion,
            section.Day);
        if (criteria is null)
            return new FetchedRows([], IsComplete: true);
        return new FetchedRows(
            await _tmdb.DiscoverMoviesAsync(criteria, MovieShowcaseCatalog.DiscoverPages, section.Language, ct),
            IsComplete: true);
    }

    private async Task<FetchedRows> FetchHandPickedDiscoveryAsync(
        SectionRequest section,
        IReadOnlyList<int> tmdbIds,
        CancellationToken ct)
    {
        var (from, to) = MovieShowcaseCatalog.DecadeBounds(section.Decade);
        var inDecade = (await FetchHandPickedAsync(tmdbIds, section.Language, ct))
            .Where(item => IsWithin(item.Year, from, to))
            .ToList();
        var ordered = section.Sort == MovieShowcaseSorts.TopRated
            ? inDecade.OrderByDescending(item => item.VoteAverage ?? 0).ToList()
            : inDecade;
        return MovieShowcaseCatalog.ProviderId(section.Provider) is int providerId
            ? await KeepStreamingOnAsync(ordered, providerId, section.Language, ct)
            : new FetchedRows(ordered, IsComplete: true);
    }

    private static bool IsWithin(string year, int? from, int? to)
    {
        if (from is null && to is null)
            return true;
        if (!int.TryParse(year, out var released))
            return false;
        return released >= (from ?? int.MinValue) && released <= (to ?? int.MaxValue);
    }

    private async Task<FetchedRows> KeepStreamingOnAsync(
        List<TmdbSearchItem> items,
        int providerId,
        CatalogLanguage language,
        CancellationToken ct)
    {
        var region = WatchRegion.Of(_options.TmdbWatchProvidersRegion);
        var streaming = new ConcurrentDictionary<int, bool>();
        var missing = 0;
        await Parallel.ForEachAsync(
            items,
            new ParallelOptions
            {
                MaxDegreeOfParallelism = Math.Clamp(_options.TmdbListEnrichmentMaxParallelism, 1, 16),
                CancellationToken = ct,
            },
            async (item, token) =>
            {
                var enrichment = await _tmdb.GetEnrichmentAsync(item.Id, item.MediaType, region, language, token);
                if (enrichment is null)
                    Interlocked.Increment(ref missing);
                streaming[item.Id] = enrichment?.WatchProviders.Any(offer =>
                    offer.ProviderId == providerId
                    && offer.MonetizationType == MovieShowcaseCatalog.SubscriptionMonetization) == true;
            });
        return new FetchedRows(items.Where(item => streaming.GetValueOrDefault(item.Id)).ToList(), missing == 0);
    }

    private async Task<IReadOnlyList<TmdbSearchItem>> FetchHandPickedAsync(
        IReadOnlyList<int> tmdbIds,
        CatalogLanguage language,
        CancellationToken ct)
    {
        var found = new TmdbSearchItem?[tmdbIds.Count];
        await Parallel.ForEachAsync(
            Enumerable.Range(0, tmdbIds.Count),
            new ParallelOptions
            {
                MaxDegreeOfParallelism = Math.Clamp(_options.TmdbListEnrichmentMaxParallelism, 1, 16),
                CancellationToken = ct,
            },
            async (index, token) =>
            {
                var details = await _tmdb.GetDetailsAsync(tmdbIds[index], MovieMediaType.Movie, language, token);
                found[index] = details is null ? null : HandPickedItem(details);
            });
        return found.OfType<TmdbSearchItem>().ToList();
    }

    private static TmdbSearchItem HandPickedItem(TmdbMovieDetails details) => new(
        details.Id,
        MovieMediaType.Movie,
        details.Title,
        details.ReleaseDate is { Length: >= 4 } date ? date[..4] : "",
        details.PosterUrl,
        details.VoteAverage,
        GenreIds: details.GenreIds);

    private async Task<IReadOnlyList<MovieShowcaseItemResponse>> LoadMostProposedAsync(CancellationToken ct)
    {
        var ranking = await _movies.ListMostProposedAsync(
            _options.MostProposedMinEventCount,
            _clock.GetUtcNow().AddMonths(-MovieShowcaseCatalog.MostProposedWindowMonths),
            MovieShowcaseCatalog.MostProposedLimit,
            ct);

        if (ranking.Count < _options.MostProposedMinDistinctMovies)
            return [];

        return ranking
            .Take(MovieShowcaseCatalog.MostProposedShownCount)
            .Select((row, index) => new MovieShowcaseItemResponse
            {
                Id = row.TmdbId,
                MediaType = row.MediaType,
                Title = row.Title,
                Year = row.Year,
                PosterPath = row.PosterPath,
                GenreIds = row.GenreIds,
                Rank = index + 1,
                EventCount = row.EventCount,
            })
            .ToList();
    }

    private async Task<CacheLoad<IReadOnlyList<MovieShowcaseItemResponse>>> WithRuntimesAsync(
        List<MovieShowcaseItemResponse> items,
        CatalogLanguage language,
        CancellationToken ct)
    {
        var count = Math.Clamp(_options.MovieShowcaseEnrichedCount, 0, 60);
        if (count == 0 || items.Count == 0)
            return new CacheLoad<IReadOnlyList<MovieShowcaseItemResponse>>(items, IsComplete: true);

        var region = WatchRegion.Of(_options.TmdbWatchProvidersRegion);
        var parallelism = Math.Clamp(_options.TmdbListEnrichmentMaxParallelism, 1, 16);
        var head = items.Take(count).ToList();
        var runtimes = new ConcurrentDictionary<(int, MovieMediaType), int?>();
        var missing = 0;

        await Parallel.ForEachAsync(
            head.Select(item => (item.Id, item.MediaType)).Distinct(),
            new ParallelOptions { MaxDegreeOfParallelism = parallelism, CancellationToken = ct },
            async (pair, token) =>
            {
                var enrichment = await _tmdb.GetEnrichmentAsync(pair.Id, pair.MediaType, region, language, token);
                if (enrichment is null)
                    Interlocked.Increment(ref missing);
                else if (enrichment.RuntimeMinutes is int runtime)
                    runtimes[pair] = runtime;
            });

        var isComplete = missing == 0;
        if (runtimes.IsEmpty)
            return new CacheLoad<IReadOnlyList<MovieShowcaseItemResponse>>(items, isComplete);

        var withRuntimes = items
            .Select(item => runtimes.TryGetValue((item.Id, item.MediaType), out var runtime)
                ? new MovieShowcaseItemResponse
                {
                    Id = item.Id,
                    MediaType = item.MediaType,
                    Title = item.Title,
                    Year = item.Year,
                    PosterPath = item.PosterPath,
                    VoteAverage = item.VoteAverage,
                    RuntimeMinutes = runtime,
                    GenreIds = item.GenreIds,
                    Rank = item.Rank,
                    EventCount = item.EventCount,
                }
                : item)
            .ToList();
        return new CacheLoad<IReadOnlyList<MovieShowcaseItemResponse>>(withRuntimes, isComplete);
    }

    private void RequireTmdbConfigured()
    {
        if (!_options.HasTmdbCredentials)
            throw Errors.ShowcaseUnavailable();
    }

    private TimeSpan CacheTtl() =>
        TimeSpan.FromHours(Math.Clamp(_options.MovieShowcaseCacheHours, 1, 168));

    private static MovieShowcaseItemResponse MapItem(TmdbSearchItem row) => new()
    {
        Id = row.Id,
        MediaType = row.MediaType,
        Title = row.Title,
        Year = row.Year,
        PosterPath = row.PosterPath,
        VoteAverage = row.VoteAverage,
        GenreIds = row.GenreIds ?? [],
    };

    private static MovieShowcaseListResponse BuildResponse(
        SectionRequest section,
        IReadOnlyList<MovieShowcaseItemResponse> items) => new()
        {
            Section = section.Section,
            Theme = section.Theme,
            Items = items,
            Disclaimer = TmdbIndicativeCopy.Disclaimer,
        };

    private sealed record SectionRequest(
        string Section,
        string? Theme = null,
        IReadOnlyList<int>? Genres = null,
        int? CollectionId = null,
        string? Provider = null,
        int? SeedTmdbId = null,
        MovieMediaType SeedMediaType = MovieMediaType.Movie,
        int? PersonId = null,
        CatalogLanguage Language = CatalogLanguage.French,
        string? Decade = null,
        bool Recent = false,
        string? Sort = null)
    {
        public DateOnly Day { get; init; }

        public IReadOnlyList<int> GenreIds => Genres ?? [];

        public ShowcaseDiscoveryFilters Filters =>
            new(GenreIds, Theme, Provider, Decade, Recent, Sort == MovieShowcaseSorts.TopRated);

        public bool IsSharedAcrossInstances => Section switch
        {
            MovieShowcaseSections.Recommendations or MovieShowcaseSections.Collection or MovieShowcaseSections.Director => false,
            MovieShowcaseSections.Trending or MovieShowcaseSections.Discover => GenreIds.Count <= 1,
            _ => true,
        };

        public string CacheKey =>
            $"showcase-v2:{Language.TmdbCode()}:{Section}:{Theme ?? "-"}:{(GenreIds.Count == 0 ? "-" : string.Join(",", GenreIds))}"
            + $":{CollectionId?.ToString() ?? "-"}:{Provider ?? "-"}:{SeedKey}{PersonKey}{DiscoveryKey}";

        private string DiscoveryKey
        {
            get
            {
                if (Section != MovieShowcaseSections.Discover)
                    return string.Empty;
                var recent = Recent ? "recent" : "-";
                return $":{Decade ?? "-"}:{recent}:{Sort ?? MovieShowcaseSorts.Popular}";
            }
        }

        private string PersonKey => PersonId is int id ? $":person-{id}" : string.Empty;

        private string SeedKey => SeedTmdbId switch
        {
            int id when SeedMediaType == MovieMediaType.Tv => $"tv-{id}",
            int id => $"{id}",
            _ => "-",
        };

        public static SectionRequest From(MovieShowcaseQuery query) =>
            Parse(query) with { Language = query.Language };

        private static SectionRequest Parse(MovieShowcaseQuery query)
        {
            var section = (query.Section ?? string.Empty).Trim().ToLowerInvariant();
            return section switch
            {
                MovieShowcaseSections.Trending => new SectionRequest(section, Genres: KnownGenreIds(query.GenreIds)),
                MovieShowcaseSections.NowPlaying or MovieShowcaseSections.MostProposed => new SectionRequest(section),
                MovieShowcaseSections.Theme => new SectionRequest(
                    section,
                    Theme: MovieShowcaseCatalog.ThemeKey(query.Theme) ?? throw Errors.UnknownTheme()),
                MovieShowcaseSections.Provider => new SectionRequest(
                    section,
                    Provider: MovieShowcaseCatalog.ProviderKey(query.Provider) ?? throw Errors.UnknownPlatform()),
                MovieShowcaseSections.Collection => new SectionRequest(
                    section,
                    CollectionId: KnownCollectionId(query.CollectionId)),
                MovieShowcaseSections.Recommendations => new SectionRequest(
                    section,
                    SeedTmdbId: query.SeedTmdbId is > 0 and <= MovieShowcaseCatalog.MaxSeedTmdbId
                        ? query.SeedTmdbId
                        : throw Errors.ReferenceMovieMissing(),
                    SeedMediaType: query.SeedMediaType == MovieMediaType.Tv ? MovieMediaType.Tv : MovieMediaType.Movie),
                MovieShowcaseSections.Discover => ParseDiscovery(section, query),
                MovieShowcaseSections.Director => new SectionRequest(
                    section,
                    PersonId: query.PersonId is > 0 and <= MovieShowcaseCatalog.MaxSeedTmdbId
                        ? query.PersonId
                        : throw Errors.ReferenceMovieMissing()),
                _ => throw Errors.UnknownSection(),
            };
        }

        private static SectionRequest ParseDiscovery(string section, MovieShowcaseQuery query)
        {
            var theme = Known(query.Theme, MovieShowcaseCatalog.ThemeKey, Errors.UnknownTheme);
            return new SectionRequest(
                section,
                Theme: theme,
                Genres: theme is null ? KnownGenreIds(query.GenreIds) : [],
                Provider: Known(query.Provider, MovieShowcaseCatalog.ProviderKey, Errors.UnknownPlatform),
                Decade: Known(query.Decade, MovieShowcaseCatalog.DecadeKey, Errors.UnknownDecade),
                Recent: query.Recent,
                Sort: Known(query.Sort, MovieShowcaseCatalog.SortKey, Errors.UnknownSort));
        }

        private static string? Known(string? value, Func<string?, string?> keyOf, Func<BadRequestException> unknown)
        {
            if (string.IsNullOrWhiteSpace(value))
                return null;
            return keyOf(value) ?? throw unknown();
        }

        private static int KnownCollectionId(int? collectionId)
        {
            if (collectionId is not > 0)
                throw Errors.CollectionIdMissing();
            return collectionId.Value <= MovieShowcaseCatalog.MaxSeedTmdbId
                ? collectionId.Value
                : throw Errors.UnknownCollection();
        }

        private static List<int> KnownGenreIds(IReadOnlyList<int>? genreIds)
        {
            List<int> ids = genreIds is null ? [] : genreIds.Where(id => id > 0).Distinct().Order().ToList();
            return ids.TrueForAll(MovieShowcaseCatalog.IsTmdbMovieGenre) ? ids : throw Errors.UnknownGenre();
        }
    }
}
