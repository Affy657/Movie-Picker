import { useCallback, useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchNightWatchers } from '@/features/events/api/eventMoviesApi';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import { queryKeys } from '@/shared/hooks/queryKeys';

const MAX_TITLES = 40;

function titleKey(tmdbId: number, mediaType: string | null | undefined): string {
  return `${mediaType ?? 'movie'}-${tmdbId}`;
}

export function useNightWatchers(slug: string, enabled: boolean) {
  const [asked, setAsked] = useState('');
  const onItemsShown = useCallback((items: readonly MovieSearchItem[]) => {
    const keys = [...new Set(items.map((item) => titleKey(item.id, item.mediaType)))];
    setAsked(keys.slice(0, MAX_TITLES).join(','));
  }, []);
  const query = useQuery({
    queryKey: queryKeys.event.watchers(slug, asked),
    queryFn: ({ signal }) => fetchNightWatchers(slug, asked.split(','), signal),
    enabled: enabled && asked.length > 0,
    staleTime: 1000 * 60,
    placeholderData: keepPreviousData,
  });
  const byTitle = useMemo(
    () =>
      new Map(
        (query.data ?? []).map((title) => [
          titleKey(title.tmdbId, title.mediaType),
          title.participantIds,
        ])
      ),
    [query.data]
  );
  const watchersOf = useCallback(
    (item: MovieSearchItem): readonly string[] =>
      byTitle.get(titleKey(item.id, item.mediaType)) ?? [],
    [byTitle]
  );
  return { onItemsShown, watchersOf };
}
