import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { fetchTriggerWarnings } from '@/features/movies/api/moviesApi';
import {
  visibleTriggerWarnings,
  type TriggerWarning,
} from '@/features/movies/utils/triggerWarnings';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieMediaType } from '@/shared/types/movie';

const TRIGGER_WARNINGS_CACHE_MS = 1000 * 60 * 60;

export function useTriggerWarnings(tmdbId: number, mediaType: MovieMediaType): TriggerWarning[] {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: queryKeys.movies.triggerWarnings(tmdbId, mediaType),
    queryFn: ({ signal }) => fetchTriggerWarnings(tmdbId, { signal, mediaType }),
    enabled: tmdbId > 0,
    staleTime: TRIGGER_WARNINGS_CACHE_MS,
    gcTime: TRIGGER_WARNINGS_CACHE_MS,
    retry: false,
  });
  return visibleTriggerWarnings(data, user?.hiddenTriggerWarnings);
}
