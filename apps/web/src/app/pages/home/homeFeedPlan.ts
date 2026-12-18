import type { Translate } from '@/shared/i18n';
import type { MovieMediaType } from '@/shared/types/movie';
import { ROUTES } from '@/app/routes';
import {
  SHOWCASE_DECADES,
  type ShowcaseDecade,
  type ShowcaseProvider,
  type ShowcaseQuery,
  type ShowcaseTheme,
} from '@/features/movies/api/showcaseApi';
import {
  PROVIDER_KEYS,
  THEME_KEYS,
  TRENDING_GENRE_IDS,
  seasonalTheme,
} from '@/features/movies/showcaseSections';
import {
  HOME_FILTER_GENRE_IDS,
  discoverQuery,
  homeFiltersSearch,
  setHomeFilter,
  type HomeFilters,
} from './homeFilters';

export interface HeadingWords {
  t: Translate;
  genre: (genreId: number) => string;
  provider: (provider: ShowcaseProvider) => string;
  theme: (theme: ShowcaseTheme) => string;
  decade: (decade: ShowcaseDecade) => string;
}

export type Heading = (words: HeadingWords) => string;

export type RailFormat = 'large' | 'medium' | 'small';

export interface RecommendationSeed {
  tmdbId: number;
  mediaType?: MovieMediaType;
  title?: string;
}

interface RowBase {
  key: string;
}

export interface ShowcaseRowPlan extends RowBase {
  kind: 'showcase';
  query: ShowcaseQuery;
  heading: Heading;
  format: RailFormat;
  numbered?: boolean;
  cover?: boolean;
  seeAllTo?: string;
}

export interface TopTenRowPlan extends RowBase {
  kind: 'top10';
  query: ShowcaseQuery;
  heading: Heading;
  seeAllTo?: string;
}

export interface PersonalRowPlan extends RowBase {
  kind: 'watchlist' | 'friends';
  heading: Heading;
  filters: HomeFilters;
}

export interface LetterboxdRowPlan extends RowBase {
  kind: 'letterboxd';
  heading: Heading;
  filters: HomeFilters;
}

export interface SpotlightRowPlan extends RowBase {
  kind: 'spotlight';
  candidates: ReadonlyArray<{ provider: ShowcaseProvider; query: ShowcaseQuery }>;
  skip: number;
}

export interface ProviderFansRowPlan extends RowBase {
  kind: 'providerFans';
  heading: Heading;
  filters: HomeFilters;
}

export interface CatalogFansRowPlan extends RowBase {
  kind: 'themeFans' | 'sagaFans';
}

export interface GridRowPlan extends RowBase {
  kind: 'grid';
  query: ShowcaseQuery;
  heading: Heading;
}

export type HomeRowPlan =
  | ShowcaseRowPlan
  | TopTenRowPlan
  | PersonalRowPlan
  | LetterboxdRowPlan
  | SpotlightRowPlan
  | ProviderFansRowPlan
  | CatalogFansRowPlan
  | GridRowPlan;

export interface PersonalSources {
  seeds: readonly RecommendationSeed[];
  hasWatchlist: boolean;
  hasFriends: boolean;
}

export const FIRST_LOT_SIZE = 6;
export const LOT_SIZE = 4;
const SPOTLIGHT_EVERY = 6;
const PERSONAL_EVERY = 3;
const OUT_OF_SEASON: ReadonlySet<ShowcaseTheme> = new Set(['noel', 'saint-valentin', 'vacances']);
const TOP_RATED_GENRES: readonly number[] = [18, 53, 35, 27, 878, 16, 80, 10749];
const TRENDABLE_GENRE_IDS: readonly number[] = TRENDING_GENRE_IDS;

const RELATED_THEMES: Readonly<Record<number, readonly ShowcaseTheme[]>> = {
  27: ['zombies', 'tueurs-en-serie', 'huis-clos', 'survie'],
  35: ['comedies-francaises', 'feel-good', 'vacances', 'comedies-musicales'],
  878: ['science-fiction', 'dystopies', 'voyages-dans-le-temps'],
  53: ['twist', 'huis-clos', 'tueurs-en-serie', 'braquages'],
  80: ['braquages', 'tueurs-en-serie', 'twist'],
  18: ['histoires-vraies', 'grandes-fresques', 'indetronables'],
  28: ['braquages', 'survie', 'sport'],
  12: ['road-movies', 'survie', 'grandes-fresques'],
  16: ['animation-japonaise', 'en-famille'],
  10751: ['en-famille', 'noel', 'feel-good'],
  10749: ['saint-valentin', 'feel-good'],
  10752: ['guerre', 'histoires-vraies'],
  37: ['westerns'],
  10402: ['comedies-musicales'],
  36: ['histoires-vraies', 'grandes-fresques'],
  9648: ['twist', 'huis-clos'],
  14: ['voyages-dans-le-temps', 'en-famille'],
  99: ['sport', 'histoires-vraies'],
};

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function seededRandom(seed: string): () => number {
  let state = 0;
  for (const char of seed) state = (Math.imul(state, 31) + char.codePointAt(0)!) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffledForDay<T>(items: readonly T[], seed: string): T[] {
  const random = seededRandom(seed);
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap]!, shuffled[index]!];
  }
  return shuffled;
}

function homeWith(filters: HomeFilters): string {
  return `${ROUTES.home}${homeFiltersSearch(filters)}`;
}

function spotlight(
  key: string,
  providers: readonly ShowcaseProvider[],
  filters: HomeFilters,
  skip = 0
): SpotlightRowPlan {
  return {
    kind: 'spotlight',
    key,
    skip,
    candidates: providers.map((provider) => ({
      provider,
      query: discoverQuery({ ...filters, provider }, { recent: true }),
    })),
  };
}

function themeRow(theme: ShowcaseTheme, format: RailFormat, cover = false): ShowcaseRowPlan {
  return {
    kind: 'showcase',
    key: `theme-${theme}`,
    query: { section: 'theme', theme },
    heading: ({ theme: label }) => label(theme),
    format,
    cover: cover && format !== 'large',
    seeAllTo: ROUTES.showcaseTheme(theme),
  };
}

function providerRow(provider: ShowcaseProvider, cover = true): ShowcaseRowPlan {
  return {
    kind: 'showcase',
    key: `provider-${provider}`,
    query: { section: 'provider', provider },
    heading: ({ t, provider: label }) => t('home.feed.onProvider', { provider: label(provider) }),
    format: 'medium',
    cover,
    seeAllTo: homeWith({ provider }),
  };
}

function genreRow(genre: number, format: RailFormat = 'medium'): ShowcaseRowPlan {
  return {
    kind: 'showcase',
    key: `genre-${genre}`,
    query: { section: 'trending', genreIds: [genre] },
    heading: ({ genre: label }) => label(genre),
    format,
    seeAllTo: homeWith({ genre }),
  };
}

function recommendationRow(seed: RecommendationSeed, index: number): ShowcaseRowPlan {
  return {
    kind: 'showcase',
    key: `recommendations-${index}-${seed.tmdbId}`,
    query: {
      section: 'recommendations',
      seedTmdbId: seed.tmdbId,
      seedMediaType: seed.mediaType,
    },
    heading: ({ t }) =>
      seed.title
        ? t('showcase.sections.becauseYouLiked', { title: seed.title })
        : t('showcase.sections.recommendedTab'),
    format: 'medium',
    seeAllTo: ROUTES.showcaseRecommendations(seed.tmdbId, seed.mediaType),
  };
}

function interleave(
  catalog: readonly HomeRowPlan[],
  personal: readonly HomeRowPlan[],
  every: number
): HomeRowPlan[] {
  const rows: HomeRowPlan[] = [];
  const queue = [...personal];
  catalog.forEach((row, index) => {
    rows.push(row);
    const next = queue[0];
    if ((index + 1) % (every - 1) === 0 && next) {
      rows.push(next);
      queue.shift();
    }
  });
  return [...rows, ...queue];
}

function withSpotlights(
  rows: readonly HomeRowPlan[],
  providers: readonly ShowcaseProvider[]
): HomeRowPlan[] {
  const shown = new Map<ShowcaseProvider, number>([[providers[0]!, 1]]);
  const result: HomeRowPlan[] = [];
  rows.forEach((row, index) => {
    result.push(row);
    if ((index + 1) % SPOTLIGHT_EVERY !== 0) return;
    const provider = providers[((index + 1) / SPOTLIGHT_EVERY) % providers.length]!;
    const skip = shown.get(provider) ?? 0;
    shown.set(provider, skip + 1);
    result.push(spotlight(`spotlight-${provider}-${skip}`, [provider], {}, skip));
  });
  return result;
}

export function planHomeFeed(date: Date, personal: PersonalSources): HomeRowPlan[] {
  const seed = dayKey(date);
  const providers = shuffledForDay(PROVIDER_KEYS, `${seed}:providers`);
  const season = seasonalTheme(date);
  const themes = shuffledForDay(
    THEME_KEYS.filter(
      (theme) => theme !== season && theme !== 'classiques' && !OUT_OF_SEASON.has(theme)
    ),
    `${seed}:themes`
  );
  const genres = shuffledForDay(HOME_FILTER_GENRE_IDS, `${seed}:genres`);
  const [headProvider, ...otherProviders] = providers;
  const [headTheme, ...otherThemes] = themes;
  const headGenre = genres.find((genre) => TRENDABLE_GENRE_IDS.includes(genre))!;
  const [firstSeed, ...laterSeeds] = personal.seeds;

  const head: HomeRowPlan[] = [
    {
      kind: 'top10',
      key: 'top10',
      query: { section: 'trending' },
      heading: ({ t }) => t('home.feed.topTen'),
      seeAllTo: ROUTES.showcaseTrending,
    },
    ...(firstSeed ? [recommendationRow(firstSeed, 0)] : []),
    {
      kind: 'providerFans',
      key: 'provider-fans',
      heading: ({ t }) => t('home.feed.streaming'),
      filters: {},
    },
    {
      kind: 'showcase',
      key: 'now-playing',
      query: { section: 'now-playing' },
      heading: ({ t }) => t('showcase.sections.nowPlayingTitle'),
      format: 'large',
      seeAllTo: ROUTES.showcaseNowPlaying,
    },
    spotlight(`spotlight-${headProvider!}`, [headProvider!], {}),
    ...(personal.hasWatchlist
      ? [
          {
            kind: 'watchlist',
            key: 'watchlist',
            heading: ({ t }) => t('home.feed.watchlist'),
            filters: {},
          } satisfies PersonalRowPlan,
        ]
      : []),
    themeRow(season ?? headTheme!, 'medium', true),
    ...(personal.hasFriends
      ? [
          {
            kind: 'friends',
            key: 'friends',
            heading: ({ t }) => t('home.feed.friends'),
            filters: {},
          } satisfies PersonalRowPlan,
        ]
      : []),
    { kind: 'themeFans', key: 'theme-fans' },
    {
      kind: 'showcase',
      key: 'most-proposed',
      query: { section: 'most-proposed' },
      heading: ({ t }) => t('showcase.sections.mostProposedTitle'),
      format: 'small',
      numbered: true,
      seeAllTo: ROUTES.showcaseMostProposed,
    },
    providerRow(headProvider!),
    genreRow(headGenre),
    {
      kind: 'letterboxd',
      key: 'letterboxd',
      heading: ({ t }) => t('letterboxdTop.title'),
      filters: {},
    },
    themeRow('classiques', 'large'),
    { kind: 'sagaFans', key: 'saga-fans' },
  ];

  const formats: readonly RailFormat[] = ['medium', 'small', 'medium', 'large'];
  const catalog = shuffledForDay(
    [...(season ? [headTheme!] : []), ...otherThemes].map((theme, index) =>
      themeRow(theme, formats[index % formats.length]!, index % 3 === 0)
    ),
    `${seed}:catalog-themes`
  );
  const reserveCatalog: HomeRowPlan[] = shuffledForDay(
    [
      ...catalog,
      ...otherProviders.map((provider) => providerRow(provider)),
      ...genres.filter((genre) => genre !== headGenre).map((genre) => genreRow(genre)),
      ...providers.map((provider): ShowcaseRowPlan => ({
        kind: 'showcase',
        key: `recent-${provider}`,
        query: discoverQuery({ provider }, { recent: true }),
        heading: ({ t, provider: label }) => t('home.feed.recentOn', { provider: label(provider) }),
        format: 'small',
        seeAllTo: homeWith({ provider }),
      })),
      ...TOP_RATED_GENRES.map((genre): ShowcaseRowPlan => ({
        kind: 'showcase',
        key: `top-rated-${genre}`,
        query: discoverQuery({ genre }, { sort: 'top-rated' }),
        heading: ({ t, genre: label }) => t('home.feed.topRatedIn', { genre: label(genre) }),
        format: 'large',
        seeAllTo: homeWith({ genre }),
      })),
    ],
    `${seed}:reserve`
  );
  const reservePersonal = laterSeeds.map((later, index) => recommendationRow(later, index + 1));

  return [
    ...head,
    ...withSpotlights(interleave(reserveCatalog, reservePersonal, PERSONAL_EVERY), providers),
  ];
}

function filteredRows(filters: HomeFilters): HomeRowPlan[] {
  const narrowed = (family: keyof HomeFilters, value: HomeFilters[keyof HomeFilters]) =>
    setHomeFilter(filters, family, value as never);
  const rows: HomeRowPlan[] = [
    {
      kind: 'showcase',
      key: 'recent',
      query: discoverQuery(filters, { recent: true }),
      heading: ({ t }) => t('home.feed.recent'),
      format: 'medium',
    },
    {
      kind: 'showcase',
      key: 'top-rated',
      query: discoverQuery(filters, { sort: 'top-rated' }),
      heading: ({ t }) => t('home.feed.topRated'),
      format: 'large',
    },
  ];
  if (filters.genre !== undefined && filters.theme === undefined) {
    for (const theme of RELATED_THEMES[filters.genre] ?? []) {
      const themed = narrowed('theme', theme);
      rows.push({
        kind: 'showcase',
        key: `theme-${theme}`,
        query: discoverQuery(themed),
        heading: ({ theme: label }) => label(theme),
        format: 'medium',
        cover: true,
        seeAllTo: homeWith(themed),
      });
    }
  }
  if (filters.provider === undefined) {
    for (const provider of PROVIDER_KEYS) {
      const onProvider = narrowed('provider', provider);
      rows.push({
        kind: 'showcase',
        key: `provider-${provider}`,
        query: discoverQuery(onProvider),
        heading: ({ t, provider: label }) =>
          t('home.feed.onProvider', { provider: label(provider) }),
        format: 'medium',
        seeAllTo: homeWith(onProvider),
      });
    }
  }
  if (filters.decade === undefined) {
    SHOWCASE_DECADES.forEach((decade, index) => {
      const inDecade = narrowed('decade', decade);
      rows.push({
        kind: 'showcase',
        key: `decade-${decade}`,
        query: discoverQuery(inDecade),
        heading: ({ decade: label }) => label(decade),
        format: index % 2 === 0 ? 'medium' : 'small',
        seeAllTo: homeWith(inDecade),
      });
    });
  }
  if (filters.genre === undefined && filters.theme === undefined) {
    for (const genre of HOME_FILTER_GENRE_IDS) {
      const inGenre = narrowed('genre', genre);
      rows.push({
        kind: 'showcase',
        key: `genre-${genre}`,
        query: discoverQuery(inGenre),
        heading: ({ genre: label }) => label(genre),
        format: 'medium',
        seeAllTo: homeWith(inGenre),
      });
    }
  }
  return rows;
}

export function planFilteredFeed(filters: HomeFilters, date: Date): HomeRowPlan[] {
  const providers = filters.provider
    ? [filters.provider]
    : shuffledForDay(PROVIDER_KEYS, `${dayKey(date)}:providers`);
  const catalogOnly = filters.provider === undefined && filters.theme === undefined;
  return [
    spotlight('spotlight', providers, filters),
    {
      kind: 'top10',
      key: 'top10',
      query: discoverQuery(filters),
      heading: ({ t }) => t('home.feed.topTen'),
    },
    ...(filters.provider === undefined
      ? [
          {
            kind: 'providerFans',
            key: 'provider-fans',
            heading: ({ t }) => t('home.feed.streaming'),
            filters,
          } satisfies ProviderFansRowPlan,
        ]
      : []),
    ...filteredRows(filters),
    ...(catalogOnly
      ? [
          {
            kind: 'letterboxd',
            key: 'letterboxd',
            heading: ({ t }) => t('letterboxdTop.title'),
            filters,
          } satisfies LetterboxdRowPlan,
          {
            kind: 'watchlist',
            key: 'watchlist',
            heading: ({ t }) => t('home.feed.watchlist'),
            filters,
          } satisfies PersonalRowPlan,
        ]
      : []),
    {
      kind: 'grid',
      key: 'all',
      query: discoverQuery(filters),
      heading: ({ t }) => t('home.feed.all'),
    },
  ];
}
