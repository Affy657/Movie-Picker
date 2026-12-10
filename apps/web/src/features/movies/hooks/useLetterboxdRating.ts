import { useMemo } from 'react';
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query';
import { fetchLetterboxdRating, type LetterboxdRating } from '@/features/movies/api/moviesApi';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieMediaType } from '@/shared/types/movie';

export const LETTERBOXD_TO_RATING = 2;

const LETTERBOXD_RATING_CACHE_MS = 1000 * 60 * 60;
const MISSING_RATING_RETRY_MS = 1000 * 60 * 2;
const LETTERBOXD_FILM_PAGE = /^https:\/\/letterboxd\.com\/film\/[a-z0-9-]+\/$/;

type RatedTitle = { tmdbId: number; mediaType?: MovieMediaType };

function letterboxdRatingQuery(tmdbId: number, enabled: boolean) {
  return {
    queryKey: queryKeys.movies.letterboxdRating(tmdbId),
    queryFn: ({ signal }: { signal: AbortSignal }) => fetchLetterboxdRating(tmdbId, { signal }),
    enabled,
    staleTime: (query: { state: { data: LetterboxdRating | null | undefined } }) =>
      letterboxdRatingFreshFor(query.state.data),
    gcTime: LETTERBOXD_RATING_CACHE_MS,
    retry: false,
  };
}

export function letterboxdRatingFreshFor(answer: LetterboxdRating | null | undefined): number {
  return answer ? LETTERBOXD_RATING_CACHE_MS : MISSING_RATING_RETRY_MS;
}

function trustedRating(data: LetterboxdRating | null | undefined): LetterboxdRating | null {
  return data && LETTERBOXD_FILM_PAGE.test(data.url) ? data : null;
}

function answeredRatings(
  results: UseQueryResult<LetterboxdRating | null>[]
): (LetterboxdRating | null | undefined)[] {
  return results.map((result) => result.data);
}

function hasLetterboxdPage({ tmdbId, mediaType }: RatedTitle): boolean {
  return tmdbId > 0 && (mediaType ?? 'movie') === 'movie';
}

export function useLetterboxdRating(
  tmdbId: number,
  mediaType: MovieMediaType
): LetterboxdRating | null {
  const { data } = useQuery(
    letterboxdRatingQuery(tmdbId, hasLetterboxdPage({ tmdbId, mediaType }))
  );
  return trustedRating(data);
}

export function useLetterboxdRatings(
  titles: readonly RatedTitle[],
  enabled: boolean
): ReadonlyMap<number, LetterboxdRating> {
  const idsKey = enabled
    ? [...new Set(titles.filter(hasLetterboxdPage).map((title) => title.tmdbId))].join(',')
    : '';
  const tmdbIds = useMemo(() => (idsKey ? idsKey.split(',').map(Number) : []), [idsKey]);
  const answers = useQueries({
    queries: tmdbIds.map((tmdbId) => letterboxdRatingQuery(tmdbId, true)),
    combine: answeredRatings,
  });
  return useMemo(() => {
    const ratings = new Map<number, LetterboxdRating>();
    tmdbIds.forEach((tmdbId, index) => {
      const rating = trustedRating(answers[index]);
      if (rating) ratings.set(tmdbId, rating);
    });
    return ratings;
  }, [answers, tmdbIds]);
}
