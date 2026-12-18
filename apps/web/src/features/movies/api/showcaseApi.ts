import { fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import type { MovieMediaType } from '@/shared/types/movie';

export const SHOWCASE_STALE_TIME = 1000 * 60 * 30;

export type ShowcaseSection = ShowcaseListResponse['section'];

export const SHOWCASE_THEMES = [
  'noel',
  'frissons',
  'saint-valentin',
  'vacances',
  'comedies-francaises',
  'braquages',
  'science-fiction',
  'westerns',
  'guerre',
  'zombies',
  'comedies-musicales',
  'sport',
  'classiques',
  'annees-70',
  'annees-80',
  'annees-90',
  'annees-2000',
  'annees-2010',
  'twist',
  'voyages-dans-le-temps',
  'histoires-vraies',
  'road-movies',
  'huis-clos',
  'survie',
  'tueurs-en-serie',
  'dystopies',
  'moins-de-90-min',
  'en-famille',
  'feel-good',
  'grandes-fresques',
  'indetronables',
  'pepites-a24',
  'cinema-coreen',
  'animation-japonaise',
  'cinema-italien',
] as const;

export type ShowcaseTheme = (typeof SHOWCASE_THEMES)[number];

export const SHOWCASE_PROVIDERS = [
  'netflix',
  'prime-video',
  'disney-plus',
  'canal-plus',
  'apple-tv-plus',
] as const;

export type ShowcaseProvider = (typeof SHOWCASE_PROVIDERS)[number];

export const SHOWCASE_DECADES = [
  '2020',
  '2010',
  '2000',
  '1990',
  '1980',
  '1970',
  'before-1970',
] as const;

export type ShowcaseDecade = (typeof SHOWCASE_DECADES)[number];

export type ShowcaseSort = 'popular' | 'top-rated';

export type ShowcaseItem = ApiSchemas['MovieShowcaseItemResponse'];

export type ShowcaseListResponse = ApiSchemas['MovieShowcaseListResponse'];

export type MovieCollection = ApiSchemas['MovieCollectionResponse'];

export type ShowcaseThemePreview = ApiSchemas['MovieShowcaseThemeResponse'];

export type MovieCollectionListResponse = ApiSchemas['MovieCollectionListResponse'];

export interface ShowcaseQuery {
  section: ShowcaseSection;
  theme?: ShowcaseTheme;
  genreIds?: number[];
  collectionId?: number;
  provider?: ShowcaseProvider;
  seedTmdbId?: number;
  seedMediaType?: MovieMediaType;
  personId?: number;
  decade?: ShowcaseDecade;
  recent?: boolean;
  sort?: ShowcaseSort;
}

export function showcaseQueryKey(query: ShowcaseQuery): readonly unknown[] {
  return [
    'movies',
    'showcase',
    query.section,
    query.theme ?? '',
    (query.genreIds ?? []).join(','),
    query.collectionId ?? 0,
    query.provider ?? '',
    query.seedTmdbId ?? 0,
    query.seedMediaType ?? 'movie',
    query.personId ?? 0,
    query.decade ?? '',
    query.recent ? 'recent' : '',
    query.sort ?? 'popular',
  ] as const;
}

export async function fetchMovieShowcase(
  query: ShowcaseQuery,
  signal?: AbortSignal
): Promise<ShowcaseListResponse> {
  const params = new URLSearchParams({ section: query.section });
  if (query.theme) params.set('theme', query.theme);
  if (query.genreIds?.length) params.set('genreIds', query.genreIds.join(','));
  if (query.collectionId != null) params.set('collectionId', String(query.collectionId));
  if (query.provider) params.set('provider', query.provider);
  if (query.seedTmdbId != null) params.set('seedTmdbId', String(query.seedTmdbId));
  if (query.seedMediaType === 'tv') params.set('seedMediaType', 'tv');
  if (query.personId != null) params.set('personId', String(query.personId));
  if (query.decade) params.set('decade', query.decade);
  if (query.recent) params.set('recent', 'true');
  if (query.sort && query.sort !== 'popular') params.set('sort', query.sort);

  const raw = await fetchApi<ShowcaseListResponse>(
    `/movies/showcase?${params.toString()}`,
    signal ? { signal } : undefined
  );
  return {
    section: raw.section ?? query.section,
    theme: raw.theme ?? null,
    items: raw.items ?? [],
    disclaimer: raw.disclaimer ?? '',
    tmdbAttributionUrl: raw.tmdbAttributionUrl ?? '',
  };
}

export async function fetchMovieCollections(
  signal?: AbortSignal
): Promise<MovieCollectionListResponse> {
  const raw = await fetchApi<MovieCollectionListResponse>(
    '/movies/collections',
    signal ? { signal } : undefined
  );
  return {
    items: raw.items ?? [],
    disclaimer: raw.disclaimer ?? '',
    tmdbAttributionUrl: raw.tmdbAttributionUrl ?? '',
  };
}

export async function fetchShowcaseThemes(signal?: AbortSignal): Promise<ShowcaseThemePreview[]> {
  const raw = await fetchApi<ApiSchemas['MovieShowcaseThemeListResponse']>(
    '/movies/showcase/themes',
    signal ? { signal } : undefined
  );
  return (raw.items ?? []).map((item) => ({ theme: item.theme, posters: item.posters ?? [] }));
}
