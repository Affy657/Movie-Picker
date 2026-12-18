import { useQuery } from '@tanstack/react-query';
import { fetchFriendsWatched } from '@/features/movies/api/moviesApi';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieMediaType } from '@/shared/types/movie';

export function useFriendsWatched(tmdbId: number, mediaType: MovieMediaType, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.movies.friendsWatched(tmdbId, mediaType),
    queryFn: ({ signal }) => fetchFriendsWatched(tmdbId, { signal, mediaType }),
    enabled: enabled && tmdbId > 0,
    staleTime: 1000 * 60,
  });
}
