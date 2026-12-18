import {
  SHOWCASE_DECADES,
  type ShowcaseDecade,
  type ShowcaseProvider,
  type ShowcaseQuery,
  type ShowcaseTheme,
} from '@/features/movies/api/showcaseApi';
import { THEME_KEYS, isShowcaseProvider } from '@/features/movies/showcaseSections';

export interface HomeFilters {
  genre?: number;
  provider?: ShowcaseProvider;
  decade?: ShowcaseDecade;
  theme?: ShowcaseTheme;
}

export type HomeFilterFamily = keyof HomeFilters;

export const HOME_FILTER_GENRE_IDS: readonly number[] = [
  28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53, 10752, 37,
];

const DECADE_THEMES: ReadonlySet<ShowcaseTheme> = new Set([
  'classiques',
  'annees-70',
  'annees-80',
  'annees-90',
  'annees-2000',
  'annees-2010',
]);

export const HOME_FILTER_THEMES: readonly ShowcaseTheme[] = THEME_KEYS.filter(
  (theme) => !DECADE_THEMES.has(theme)
);

const PARAM_OF: Record<HomeFilterFamily, string> = {
  genre: 'genre',
  provider: 'plateforme',
  decade: 'decennie',
  theme: 'theme',
};

function readGenre(raw: string | null): number | undefined {
  const id = Number(raw);
  return HOME_FILTER_GENRE_IDS.includes(id) ? id : undefined;
}

function readDecade(raw: string | null): ShowcaseDecade | undefined {
  return SHOWCASE_DECADES.find((decade) => decade === raw);
}

function readTheme(raw: string | null): ShowcaseTheme | undefined {
  return HOME_FILTER_THEMES.find((theme) => theme === raw);
}

function withoutUndefined<T extends object>(values: T): T {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as T;
}

export function readHomeFilters(params: URLSearchParams): HomeFilters {
  const provider = params.get(PARAM_OF.provider) ?? undefined;
  const theme = readTheme(params.get(PARAM_OF.theme));
  return withoutUndefined({
    genre: theme ? undefined : readGenre(params.get(PARAM_OF.genre)),
    provider: isShowcaseProvider(provider) ? provider : undefined,
    decade: readDecade(params.get(PARAM_OF.decade)),
    theme,
  });
}

const FAMILY_ORDER: readonly HomeFilterFamily[] = ['genre', 'theme', 'provider', 'decade'];

export function homeFiltersSearch(filters: HomeFilters): string {
  const params = new URLSearchParams();
  for (const family of FAMILY_ORDER) {
    const value = filters[family];
    if (value !== undefined) params.set(PARAM_OF[family], String(value));
  }
  const search = params.toString();
  return search ? `?${search}` : '';
}

export function setHomeFilter<F extends HomeFilterFamily>(
  filters: HomeFilters,
  family: F,
  value: HomeFilters[F] | undefined
): HomeFilters {
  const next: HomeFilters = { ...filters, [family]: value };
  if (value !== undefined && family === 'theme') next.genre = undefined;
  if (value !== undefined && family === 'genre') next.theme = undefined;
  return withoutUndefined(next);
}

export function hasHomeFilters(filters: HomeFilters): boolean {
  return Object.values(filters).some((value) => value !== undefined);
}

export function discoverQuery(
  filters: HomeFilters,
  narrowing: Partial<Omit<ShowcaseQuery, 'section'>> = {}
): ShowcaseQuery {
  return withoutUndefined<ShowcaseQuery>({
    section: 'discover',
    genreIds: filters.genre === undefined ? undefined : [filters.genre],
    theme: filters.theme,
    provider: filters.provider,
    decade: filters.decade,
    ...narrowing,
  });
}

function decadeOfYear(year: number): ShowcaseDecade {
  if (year < 1970) return 'before-1970';
  return String(Math.min(Math.floor(year / 10) * 10, 2020)) as ShowcaseDecade;
}

export function matchesHomeFilters(
  item: { genreIds?: readonly number[] | null; year?: string | null },
  filters: HomeFilters
): boolean {
  if (filters.genre !== undefined && !(item.genreIds ?? []).includes(filters.genre)) return false;
  if (filters.decade === undefined) return true;
  const year = Number.parseInt(item.year ?? '', 10);
  return Number.isFinite(year) && decadeOfYear(year) === filters.decade;
}
