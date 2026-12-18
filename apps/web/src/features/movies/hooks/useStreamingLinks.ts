import { useQuery } from '@tanstack/react-query';
import { fetchStreamingLinks } from '@/features/movies/api/moviesApi';
import type { StreamingLinks } from '@/features/movies/utils/streamingLinks';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieMediaType } from '@/shared/types/movie';

const STREAMING_LINKS_CACHE_MS = 1000 * 60 * 60;

export function useStreamingLinks(
  tmdbId: number,
  mediaType: MovieMediaType,
  enabled: boolean
): StreamingLinks | undefined {
  const { data } = useQuery({
    queryKey: queryKeys.movies.streamingLinks(tmdbId, mediaType),
    queryFn: ({ signal }) => fetchStreamingLinks(tmdbId, { signal, mediaType }),
    enabled: enabled && tmdbId > 0,
    staleTime: STREAMING_LINKS_CACHE_MS,
    gcTime: STREAMING_LINKS_CACHE_MS,
    retry: false,
  });
  return data;
}
