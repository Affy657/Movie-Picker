import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { LetterboxdImport } from '@/features/letterboxd/api/letterboxdApi';
import { useLetterboxdImports } from '@/features/letterboxd/hooks/useLetterboxdImports';
import { isImportActive } from '@/features/letterboxd/utils/importProgress';
import {
  listChanged,
  pendingChoicesOf,
  syncMeasureOf,
} from '@/features/letterboxd/utils/syncReport';
import { invalidateWatched } from '@/features/movies/hooks/invalidateWatched';
import { invalidateWatchlist } from '@/features/movies/hooks/useWatchlist';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import { queryKeys } from '@/shared/hooks/queryKeys';

export function useLetterboxdImportWatch(): void {
  const queryClient = useQueryClient();
  const { track } = useAnalytics();
  const imports = useLetterboxdImports('active');
  const watchedIds = useRef(new Set<string>());

  const settle = useCallback(
    (finished: LetterboxdImport) => {
      if (finished.kind === 'sync' && finished.status !== 'stopped') {
        track('letterboxd_synced', {
          mode: finished.automatic ? 'auto' : 'manual',
          ...syncMeasureOf(finished),
        });
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
      if (listChanged(finished, 'watched')) void invalidateWatched(queryClient);
      else if (listChanged(finished, 'watchlist')) void invalidateWatchlist(queryClient);
      if (pendingChoicesOf(finished).length > 0)
        void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.inbox });
    },
    [queryClient, track]
  );

  useEffect(() => {
    for (const seen of [imports?.sync, imports?.export]) {
      if (!seen) continue;
      if (isImportActive(seen)) watchedIds.current.add(seen.id);
      else if (watchedIds.current.delete(seen.id)) settle(seen);
    }
  }, [imports, settle]);
}
