import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import {
  fetchLetterboxdTop,
  fetchSavedLetterboxdTop,
  LETTERBOXD_TOP_PREVIEW_SIZE,
  LETTERBOXD_TOP_SOURCE,
  type LetterboxdTop,
} from '@/features/movies/api/letterboxdTopApi';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useLocale } from '@/shared/i18n';
import type { MovieMediaType } from '@/shared/types/movie';

const READY_TOP_FRESH_MS = 1000 * 60 * 60;
const PENDING_TOP_FRESH_MS = 1000 * 60 * 5;

export type LetterboxdRanks = ReadonlyMap<number, number>;

const NO_RANKS: LetterboxdRanks = new Map();

const ranksByTop = new WeakMap<LetterboxdTop, LetterboxdRanks>();

function ranksOf(top: LetterboxdTop | undefined): LetterboxdRanks {
  if (!top?.ready) return NO_RANKS;
  const known = ranksByTop.get(top);
  if (known) return known;
  const ranks = new Map<number, number>();
  for (const item of top.items) if (item.rank != null) ranks.set(item.id, item.rank);
  ranksByTop.set(top, ranks);
  return ranks;
}

export function useLetterboxdTop(enabled = true) {
  const { tmdbLanguage } = useLocale();
  return useQuery({
    queryKey: queryKeys.movies.letterboxdTop(tmdbLanguage),
    queryFn: ({ signal }) => fetchLetterboxdTop({ signal }),
    staleTime: (query) => (query.state.data?.ready ? READY_TOP_FRESH_MS : PENDING_TOP_FRESH_MS),
    enabled,
  });
}

export function useLetterboxdTopPreview() {
  const { tmdbLanguage } = useLocale();
  return useQuery({
    queryKey: queryKeys.movies.letterboxdTopPreview(tmdbLanguage),
    queryFn: ({ signal }) => fetchLetterboxdTop({ limit: LETTERBOXD_TOP_PREVIEW_SIZE, signal }),
    staleTime: READY_TOP_FRESH_MS,
  });
}

export function useLetterboxdTopRanks(enabled = true): LetterboxdRanks {
  const { data } = useLetterboxdTop(enabled);
  return ranksOf(data);
}

export function useShowsLetterboxdRanks(): boolean {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: queryKeys.lists.savedBySource(
      LETTERBOXD_TOP_SOURCE.sourceType,
      LETTERBOXD_TOP_SOURCE.sourceId
    ),
    queryFn: ({ signal }) => fetchSavedLetterboxdTop(signal),
    enabled: !!user,
  });
  return !!user && !!data?.showsRanksOnCards;
}

export function useLetterboxdCardRanksSource(): LetterboxdRanks {
  const shows = useShowsLetterboxdRanks();
  const ranks = useLetterboxdTopRanks(shows);
  return shows ? ranks : NO_RANKS;
}

export const LetterboxdCardRanksContext = createContext<LetterboxdRanks>(NO_RANKS);

export function useLetterboxdCardRanks(): LetterboxdRanks {
  return useContext(LetterboxdCardRanksContext);
}

export function letterboxdRankOf(
  ranks: LetterboxdRanks,
  title: { tmdbId: number; mediaType?: MovieMediaType }
): number | null {
  return (title.mediaType ?? 'movie') === 'movie' ? (ranks.get(title.tmdbId) ?? null) : null;
}

export function useLetterboxdCardRank(title: {
  tmdbId: number;
  mediaType?: MovieMediaType;
}): number | null {
  return letterboxdRankOf(useLetterboxdCardRanks(), title);
}
