import type { ApiSchemas } from '@/shared/api/contract';

export const LETTERBOXD_TOP_URL = 'https://letterboxd.com/official/list/letterboxds-top-500-films/';

type TopItem = ApiSchemas['MovieShowcaseItemResponse'];

export function letterboxdTopItem(
  rank: number,
  id: number,
  overrides: Partial<TopItem> = {}
): TopItem {
  return {
    id,
    mediaType: 'movie',
    title: `Film ${id}`,
    year: '1962',
    posterPath: `https://image.tmdb.org/t/p/w154/top-${id}.jpg`,
    voteAverage: 8.4,
    runtimeMinutes: 120,
    genreIds: [18],
    rank,
    eventCount: null,
    ...overrides,
  };
}

export function letterboxdTopRanks(
  ranks: Array<[tmdbId: number, rank: number]>,
  ready = true
): ApiSchemas['LetterboxdTopRanksResponse'] {
  return { ready, ranks: ranks.map(([id, rank]) => ({ id, rank })) };
}

export function letterboxdTop(items: TopItem[], ready = true): ApiSchemas['LetterboxdTopResponse'] {
  return {
    ready,
    updatedAt: ready ? '2026-12-07T15:44:19Z' : null,
    url: LETTERBOXD_TOP_URL,
    items,
  };
}
