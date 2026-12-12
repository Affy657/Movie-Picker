import { fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';

export const LETTERBOXD_TOP_SOURCE = { sourceType: 'letterboxdTop', sourceId: 'top-500' } as const;

export type LetterboxdTop = ApiSchemas['LetterboxdTopResponse'];

export type LetterboxdTopRanks = ApiSchemas['LetterboxdTopRanksResponse'];

type SavedTop = ApiSchemas['SavedListSummaryResponse'];

export const LETTERBOXD_TOP_PREVIEW_SIZE = 3;

export async function fetchLetterboxdTop(
  options: { limit?: number; signal?: AbortSignal } = {}
): Promise<LetterboxdTop> {
  const top = await fetchApi<LetterboxdTop>(
    options.limit ? `/movies/letterboxd-top?limit=${options.limit}` : '/movies/letterboxd-top',
    options.signal ? { signal: options.signal } : undefined
  );
  return { ...top, items: Array.isArray(top.items) ? top.items : [] };
}

export async function fetchLetterboxdTopRanks(signal?: AbortSignal): Promise<LetterboxdTopRanks> {
  const top = await fetchApi<LetterboxdTopRanks>('/movies/letterboxd-top/ranks', { signal });
  return { ...top, ranks: Array.isArray(top.ranks) ? top.ranks : [] };
}

export async function fetchSavedLetterboxdTop(signal?: AbortSignal): Promise<SavedTop | null> {
  const query = new URLSearchParams(LETTERBOXD_TOP_SOURCE);
  const response = await fetchApi<ApiSchemas['SavedListsResponse'] | null>(
    `/saved-lists?${query.toString()}`,
    { signal }
  );
  return (Array.isArray(response?.items) ? response.items : [])[0] ?? null;
}
