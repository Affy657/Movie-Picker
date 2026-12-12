import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router';
import { onlineManager, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ROUTES } from '@/app/routes';
import { fetchEventBySlug } from '@/features/events/api/eventsApi';
import { fetchEventMovies } from '@/features/events/api/eventMoviesApi';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { getStoredParticipant } from '@/shared/utils/eventIdentityStorage';

function prefetchEventPage(queryClient: QueryClient, slug: string): void {
  const participantId = getStoredParticipant(slug)?.participantId ?? null;
  void queryClient
    .query({
      queryKey: queryKeys.event.detail(slug),
      queryFn: () => fetchEventBySlug(slug),
    })
    .catch(() => undefined);
  void queryClient
    .query({
      queryKey: queryKeys.movies.listFor(slug, participantId),
      queryFn: () => fetchEventMovies(slug, participantId),
    })
    .catch(() => undefined);
}

export function useEventPagePrefetch(): void {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  useEffect(() => {
    const slug = matchPath(ROUTES.eventDetailPattern, pathname)?.params.slug;
    if (slug && onlineManager.isOnline()) prefetchEventPage(queryClient, slug);
  }, [pathname, queryClient]);
}
