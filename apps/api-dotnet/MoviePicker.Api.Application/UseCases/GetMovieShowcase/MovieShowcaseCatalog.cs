using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;

namespace MoviePicker.Api.Application.UseCases.GetMovieShowcase;

public static class MovieShowcaseSections
{
    public const string Trending = "trending";
    public const string NowPlaying = "now-playing";
    public const string MostProposed = "most-proposed";
    public const string Theme = "theme";
    public const string Collection = "collection";
    public const string Provider = "provider";
    public const string Recommendations = "recommendations";
    public const string Director = "director";
    public const string Discover = "discover";
}

public static class MovieShowcaseDecades
{
    public const string Before1970 = "before-1970";
    public const string Seventies = "1970";
    public const string Eighties = "1980";
    public const string Nineties = "1990";
    public const string TwoThousands = "2000";
    public const string TwentyTens = "2010";
    public const string TwentyTwenties = "2020";
}

public static class MovieShowcaseSorts
{
    public const string Popular = "popular";
    public const string TopRated = "top-rated";
}

public sealed record ShowcaseDiscoveryFilters(
    IReadOnlyList<int> GenreIds,
    string? Theme,
    string? Provider,
    string? Decade,
    bool Recent,
    bool TopRated);

public static class MovieShowcaseCatalog
{
    public const int PagesPerSection = 5;
    public const int MostProposedLimit = 100;
    public const int MostProposedShownCount = 10;
    public const int MostProposedWindowMonths = 6;
    public const int MaxSeedTmdbId = 10_000_000;
    public const int PreviewPosterCount = 3;
    public const int DiscoverPages = 2;
    public const int DiscoverVoteCountMin = 50;
    public const int RecentVoteCountMin = 20;
    public const int TopRatedVoteCountMin = 300;
    public const string SubscriptionMonetization = "flatrate";

    private const int A24CompanyId = 41_077;
    private const int AcclaimedVoteCountMin = 3_000;
    private const int KeywordThemeVoteCountMin = 300;
    private const int RareKeywordThemeVoteCountMin = 100;
    private const string VoteAverageDescending = "vote_average.desc";

    private const int ActionGenreId = 28;
    private const int AnimationGenreId = 16;
    private const int ComedyGenreId = 35;
    private const int CrimeGenreId = 80;
    private const int DramaGenreId = 18;
    private const int FamilyGenreId = 10_751;
    private const int FantasyGenreId = 14;
    private const int HorrorGenreId = 27;
    private const int RomanceGenreId = 10_749;
    private const int ScienceFictionGenreId = 878;
    private const int ThrillerGenreId = 53;
    private const int WarGenreId = 10_752;
    private const int WesternGenreId = 37;

    private const int ChristmasKeywordId = 207_317;
    private const int SummerVacationKeywordId = 14_714;
    private const int SummerKeywordId = 13_088;
    private const int ZombieKeywordId = 12_377;
    private const int MusicalKeywordId = 4_344;
    private const int SportsKeywordId = 6_075;
    private const int TimeTravelKeywordId = 4_379;
    private const int TrueStoryKeywordId = 9_672;
    private const int SurvivalKeywordId = 10_349;
    private const int SerialKillerKeywordId = 10_714;
    private const int DystopiaKeywordId = 4_565;

    private static readonly int[] RoadTripKeywordIds = [7_312, 167_043, 374_437, 240_484];
    private static readonly int[] SingleLocationKeywordIds = [368_386, 348_145, 227_951, 2_147, 290_670, 222_334];

    private static readonly Dictionary<string, int> ProviderIds =
        new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)
        {
            ["netflix"] = 8,
            ["prime-video"] = 119,
            ["disney-plus"] = 337,
            ["canal-plus"] = 381,
            ["apple-tv-plus"] = 350,
        };

    public static IReadOnlyList<int> HomeGenreIds { get; } =
        [ActionGenreId, ComedyGenreId, ThrillerGenreId, DramaGenreId, HorrorGenreId, AnimationGenreId];

    public static IReadOnlyList<string> ProviderKeys { get; } = [.. ProviderIds.Keys];

    private static readonly Dictionary<string, (int? From, int? To)> DecadeYears =
        new(StringComparer.OrdinalIgnoreCase)
        {
            [MovieShowcaseDecades.Before1970] = (null, 1969),
            [MovieShowcaseDecades.Seventies] = (1970, 1979),
            [MovieShowcaseDecades.Eighties] = (1980, 1989),
            [MovieShowcaseDecades.Nineties] = (1990, 1999),
            [MovieShowcaseDecades.TwoThousands] = (2000, 2009),
            [MovieShowcaseDecades.TwentyTens] = (2010, 2019),
            [MovieShowcaseDecades.TwentyTwenties] = (2020, 2029),
        };

    public static IReadOnlyList<string> DecadeKeys { get; } = [.. DecadeYears.Keys];

    public static IReadOnlyList<string> SortKeys { get; } = [MovieShowcaseSorts.Popular, MovieShowcaseSorts.TopRated];

    private static readonly HashSet<int> TmdbMovieGenreIds =
    [
        28, 12, 16, 35, 80, 99, 18, 10_751, 14, 36,
        27, 10_402, 9_648, 10_749, 878, 10_770, 53, 10_752, 37,
    ];

    private static readonly IReadOnlyDictionary<string, TmdbDiscoveryCriteria> ThemeCriteria =
        new Dictionary<string, TmdbDiscoveryCriteria>(StringComparer.OrdinalIgnoreCase)
        {
            ["noel"] = new(VoteCountMin: KeywordThemeVoteCountMin, KeywordIds: [ChristmasKeywordId]),
            ["frissons"] = new(GenreIds: [HorrorGenreId, ThrillerGenreId], VoteMin: 6.0),
            ["saint-valentin"] = new(GenreIds: [RomanceGenreId], VoteMin: 7.0, VoteCountMin: 1_000),
            ["vacances"] = new(
                GenreIds: [ComedyGenreId],
                VoteCountMin: RareKeywordThemeVoteCountMin,
                KeywordIds: [SummerVacationKeywordId, SummerKeywordId],
                WithoutGenreIds: [HorrorGenreId]),
            ["comedies-francaises"] = new(GenreIds: [ComedyGenreId], OriginalLanguage: "fr", VoteMin: 6.0),
            ["braquages"] = new(GenreIds: [CrimeGenreId], VoteMin: 6.5),
            ["science-fiction"] = new(GenreIds: [ScienceFictionGenreId], VoteMin: 7.5, VoteCountMin: AcclaimedVoteCountMin),
            ["westerns"] = new(GenreIds: [WesternGenreId], VoteMin: 6.5, VoteCountMin: KeywordThemeVoteCountMin),
            ["guerre"] = new(GenreIds: [WarGenreId], VoteMin: 7.0, VoteCountMin: 500),
            ["zombies"] = new(
                VoteCountMin: KeywordThemeVoteCountMin,
                KeywordIds: [ZombieKeywordId],
                WithoutGenreIds: [AnimationGenreId, FamilyGenreId]),
            ["comedies-musicales"] = new(
                VoteCountMin: KeywordThemeVoteCountMin,
                KeywordIds: [MusicalKeywordId],
                WithoutGenreIds: [AnimationGenreId]),
            ["sport"] = new(
                VoteCountMin: KeywordThemeVoteCountMin,
                KeywordIds: [SportsKeywordId],
                WithoutGenreIds: [AnimationGenreId]),
            ["classiques"] = new(YearTo: 1969, VoteMin: 7.8, VoteCountMin: 500),
            ["annees-70"] = new(YearFrom: 1970, YearTo: 1979, VoteMin: 7.0, VoteCountMin: 500),
            ["annees-80"] = new(YearFrom: 1980, YearTo: 1989, VoteMin: 7.0),
            ["annees-90"] = new(YearFrom: 1990, YearTo: 1999, VoteMin: 7.0, VoteCountMin: 500),
            ["annees-2000"] = new(YearFrom: 2000, YearTo: 2009, VoteMin: 7.0, VoteCountMin: 500),
            ["annees-2010"] = new(YearFrom: 2010, YearTo: 2019, VoteMin: 7.0, VoteCountMin: 1_000),
            ["voyages-dans-le-temps"] = new(VoteCountMin: KeywordThemeVoteCountMin, KeywordIds: [TimeTravelKeywordId]),
            ["histoires-vraies"] = new(VoteMin: 7.0, VoteCountMin: 500, KeywordIds: [TrueStoryKeywordId]),
            ["road-movies"] = new(
                VoteCountMin: KeywordThemeVoteCountMin,
                KeywordIds: RoadTripKeywordIds,
                WithoutGenreIds: [AnimationGenreId, FantasyGenreId, FamilyGenreId]),
            ["huis-clos"] = new(
                VoteMin: 6.5,
                SortBy: VoteAverageDescending,
                VoteCountMin: RareKeywordThemeVoteCountMin,
                KeywordIds: SingleLocationKeywordIds),
            ["survie"] = new(VoteCountMin: KeywordThemeVoteCountMin, KeywordIds: [SurvivalKeywordId]),
            ["tueurs-en-serie"] = new(VoteCountMin: KeywordThemeVoteCountMin, KeywordIds: [SerialKillerKeywordId]),
            ["dystopies"] = new(VoteCountMin: KeywordThemeVoteCountMin, KeywordIds: [DystopiaKeywordId]),
            ["moins-de-90-min"] = new(RuntimeMax: 90, VoteMin: 6.5, VoteCountMin: 200),
            ["en-famille"] = new(GenreIds: [FamilyGenreId], VoteMin: 6.5, VoteCountMin: KeywordThemeVoteCountMin),
            ["feel-good"] = new(
                GenreIds: [ComedyGenreId],
                VoteMin: 7.5,
                SortBy: VoteAverageDescending,
                VoteCountMin: AcclaimedVoteCountMin,
                WithoutGenreIds: [HorrorGenreId, ThrillerGenreId, CrimeGenreId, WarGenreId, ActionGenreId, AnimationGenreId]),
            ["grandes-fresques"] = new(
                RuntimeMin: 150,
                VoteMin: 7.8,
                SortBy: VoteAverageDescending,
                VoteCountMin: AcclaimedVoteCountMin),
            ["indetronables"] = new(
                VoteMin: 8.0,
                VoteCountMin: AcclaimedVoteCountMin,
                SortBy: VoteAverageDescending),
            ["pepites-a24"] = new(VoteMin: 6.0, CompanyIds: [A24CompanyId]),
            ["cinema-coreen"] = new(OriginalLanguage: "ko", VoteMin: 7.0, VoteCountMin: 200),
            ["animation-japonaise"] = new(
                GenreIds: [AnimationGenreId],
                VoteMin: 7.0,
                OriginalLanguage: "ja",
                VoteCountMin: KeywordThemeVoteCountMin),
            ["cinema-italien"] = new(OriginalLanguage: "it", VoteMin: 7.0, VoteCountMin: 200),
        };

    private static readonly IReadOnlyDictionary<string, IReadOnlyList<int>> HandPickedThemes =
        new Dictionary<string, IReadOnlyList<int>>(StringComparer.OrdinalIgnoreCase)
        {
            ["twist"] =
            [
                550, 745, 629, 11_324, 1_124, 77, 807, 210_577, 670, 1_933,
                1_592, 2_832, 176, 2_649, 419_430, 871, 539, 827, 6_947, 9_741,
                4_553, 1_903, 206_487, 381_288, 1_018, 411_088, 46_738, 546_554, 829, 9_277,
                37_257, 25_376, 146_233, 489_999, 18_079, 75_656, 453, 21_208,
            ],
        };

    public static readonly IReadOnlyList<string> ThemeKeys = [.. ThemeCriteria.Keys, .. HandPickedThemes.Keys];

    public const int CollectionFetchParallelism = 12;

    public static readonly IReadOnlyList<int> CollectionIds =
    [
        1_241, 10, 86_311, 645, 9_485, 748,
        263, 295, 328, 119, 131_292, 131_635,
        131_296, 131_295, 531_241, 10_194, 87_359, 284_433,
        448_150, 528, 2_344, 404_609, 556, 87_096,
        33_514, 2_150, 121_938, 8_354, 84, 264,
        8_650, 656, 230, 8_945, 422_834, 8_091,
        31_562, 173_710, 86_066, 86_119, 1_570, 295_130,
        86_055, 435_259, 495_527, 399, 391_860, 558_216,
        77_816, 283_579, 313_086, 1_575, 87_118, 382_685,
        2_602, 17_255, 9_743, 9_888, 91_361, 94_032,
        304, 8_864, 115_575, 535_313, 120_794, 4_246,
        14_740, 135_483, 14_890, 85_943, 420, 5_039,
        2_326, 185_103, 2_806, 126_125, 1_733, 2_980,
        228_446, 523_855, 720_879, 9_735, 1_565, 8_580,
        86_027, 553_717, 735, 402_074, 2_366, 41_437,
        8_581, 544_669, 306_031, 90_863, 10_455, 2_794,
        9_518, 63_043, 153_010, 167_613, 14_563, 111_751,
        1_006, 70_068, 2_396, 8_537, 5_547, 1_709,
        211_721, 64_748, 489_724, 24_761, 579_870, 8_050,
        1_413_999, 10_517, 389_544, 52_835, 52_097, 103_001,
    ];

    public static TmdbDiscoveryCriteria? CriteriaForProvider(string? provider, string region)
    {
        if (string.IsNullOrWhiteSpace(provider) || !ProviderIds.TryGetValue(provider.Trim(), out var id))
            return null;

        var watchRegion = WatchRegion.Of(region);
        return new TmdbDiscoveryCriteria(
            VoteCountMin: 100,
            WatchProviderIds: [id],
            WatchRegion: watchRegion);
    }

    public static TmdbDiscoveryCriteria? CriteriaForDiscovery(
        ShowcaseDiscoveryFilters filters,
        string region,
        DateOnly today)
    {
        var themed = BaseDiscoveryCriteria(filters);
        var (decadeFrom, decadeTo) = DecadeBounds(filters.Decade);
        var yearFrom = Later(themed.YearFrom, decadeFrom);
        var yearTo = Earlier(themed.YearTo, decadeTo);
        DateOnly? releasedFrom = filters.Recent ? today.AddYears(-1) : null;
        if (yearFrom > yearTo || yearTo < releasedFrom?.Year)
            return null;

        return themed with
        {
            YearFrom = yearFrom,
            YearTo = yearTo,
            VoteCountMin = VoteFloor(filters, themed.VoteCountMin),
            SortBy = filters.TopRated ? VoteAverageDescending : themed.SortBy,
            ReleasedFrom = releasedFrom,
            ReleasedTo = filters.Recent ? today : null,
            WatchProviderIds = ProviderId(filters.Provider) is int providerId ? [providerId] : null,
            WatchRegion = filters.Provider is null ? null : WatchRegion.Of(region),
            SubscriptionOnly = filters.Provider is not null,
        };
    }

    private static TmdbDiscoveryCriteria BaseDiscoveryCriteria(ShowcaseDiscoveryFilters filters)
    {
        if (filters.Theme is not null)
            return CriteriaForTheme(filters.Theme) ?? throw new ArgumentException("Unknown theme", nameof(filters));
        return new TmdbDiscoveryCriteria(GenreIds: filters.GenreIds.Count > 0 ? filters.GenreIds : null);
    }

    public static (int? From, int? To) DecadeBounds(string? decade) =>
        decade is not null && DecadeYears.TryGetValue(decade, out var years) ? years : (null, null);

    public static int? ProviderId(string? provider) =>
        provider is not null && ProviderIds.TryGetValue(provider, out var id) ? id : null;

    private static int VoteFloor(ShowcaseDiscoveryFilters filters, int? themeFloor)
    {
        var floor = filters switch
        {
            { TopRated: true } => TopRatedVoteCountMin,
            { Recent: true } => RecentVoteCountMin,
            _ => DiscoverVoteCountMin,
        };
        return Math.Max(floor, themeFloor ?? 0);
    }

    private static int? Later(int? a, int? b) => (a, b) switch
    {
        (null, _) => b,
        (_, null) => a,
        _ => Math.Max(a.Value, b.Value),
    };

    private static int? Earlier(int? a, int? b) => (a, b) switch
    {
        (null, _) => b,
        (_, null) => a,
        _ => Math.Min(a.Value, b.Value),
    };

    public static string? DecadeKey(string? decade) => CatalogKey(DecadeKeys, decade);

    public static string? SortKey(string? sort) => CatalogKey(SortKeys, sort);

    public static IReadOnlyList<int>? HandPickedMoviesForTheme(string? theme) =>
        !string.IsNullOrWhiteSpace(theme) && HandPickedThemes.TryGetValue(theme.Trim(), out var tmdbIds)
            ? tmdbIds
            : null;

    public static TmdbDiscoveryCriteria? CriteriaForTheme(string? theme) =>
        !string.IsNullOrWhiteSpace(theme) && ThemeCriteria.TryGetValue(theme.Trim(), out var criteria)
            ? criteria
            : null;

    public static string? ThemeKey(string? theme) => CatalogKey(ThemeKeys, theme);

    public static string? ProviderKey(string? provider) => CatalogKey(ProviderKeys, provider);

    public static bool IsTmdbMovieGenre(int genreId) => TmdbMovieGenreIds.Contains(genreId);

    public static bool IsCatalogCollection(int collectionId) => CollectionIds.Contains(collectionId);

    private static string? CatalogKey(IReadOnlyList<string> keys, string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? null
            : keys.FirstOrDefault(key => string.Equals(key, value.Trim(), StringComparison.OrdinalIgnoreCase));
}
