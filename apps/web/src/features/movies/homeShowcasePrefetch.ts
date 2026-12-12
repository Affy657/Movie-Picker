import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ROUTES } from '@/app/routes';
import { queryKeys } from '@/shared/hooks/queryKeys';
import {
  SHOWCASE_STALE_TIME,
  fetchMovieCollections,
  fetchMovieShowcase,
  fetchShowcaseThemes,
  showcaseQueryKey,
  type ShowcaseQuery,
} from '@/features/movies/api/showcaseApi';
import { PROVIDER_KEYS } from '@/features/movies/showcaseSections';

export const HOME_SHOWCASE_QUERIES: ReadonlyArray<ShowcaseQuery> = [
  { section: 'provider', provider: PROVIDER_KEYS[0] },
  { section: 'trending' },
  { section: 'now-playing' },
  { section: 'most-proposed' },
];

export function prefetchHomeShowcase(queryClient: QueryClient): void {
  for (const query of HOME_SHOWCASE_QUERIES) {
    void queryClient
      .query({
        queryKey: showcaseQueryKey(query),
        queryFn: ({ signal }) => fetchMovieShowcase(query, signal),
        staleTime: SHOWCASE_STALE_TIME,
      })
      .catch(() => undefined);
  }
  void queryClient
    .query({
      queryKey: queryKeys.movies.showcaseThemes,
      queryFn: ({ signal }) => fetchShowcaseThemes(signal),
      staleTime: SHOWCASE_STALE_TIME,
    })
    .catch(() => undefined);
  void queryClient
    .query({
      queryKey: queryKeys.movies.collections,
      queryFn: ({ signal }) => fetchMovieCollections(signal),
      staleTime: SHOWCASE_STALE_TIME,
    })
    .catch(() => undefined);
}

export function useHomeShowcasePrefetch(): void {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === ROUTES.home) prefetchHomeShowcase(queryClient);
  }, [pathname, queryClient]);
}
