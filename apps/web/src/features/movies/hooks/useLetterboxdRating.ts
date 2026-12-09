import { useQuery } from '@tanstack/react-query';
import { fetchLetterboxdRating, type LetterboxdRating } from '@/features/movies/api/moviesApi';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieMediaType } from '@/shared/types/movie';

const LETTERBOXD_RATING_CACHE_MS = 1000 * 60 * 60;
const LETTERBOXD_FILM_PAGE = /^https:\/\/letterboxd\.com\/film\/[a-z0-9-]+\/$/;

export function useLetterboxdRating(
  tmdbId: number,
  mediaType: MovieMediaType
): LetterboxdRating | null {
  const { data } = useQuery({
    queryKey: queryKeys.movies.letterboxdRating(tmdbId),
    queryFn: ({ signal }) => fetchLetterboxdRating(tmdbId, { signal }),
    enabled: tmdbId > 0 && mediaType === 'movie',
    staleTime: LETTERBOXD_RATING_CACHE_MS,
    gcTime: LETTERBOXD_RATING_CACHE_MS,
    retry: false,
  });
  return data && LETTERBOXD_FILM_PAGE.test(data.url) ? data : null;
}
