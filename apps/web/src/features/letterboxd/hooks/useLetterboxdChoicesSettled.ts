import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UserProfile } from '@/features/auth/types';
import type { LetterboxdConfirmResult } from '@/features/letterboxd/api/letterboxdApi';
import { invalidateWatched } from '@/features/movies/hooks/invalidateWatched';
import { invalidateWatchlist } from '@/features/movies/hooks/useWatchlist';
import { queryKeys } from '@/shared/hooks/queryKeys';

export function useLetterboxdChoicesSettled(): (result: LetterboxdConfirmResult) => void {
  const queryClient = useQueryClient();
  return useCallback(
    (result) => {
      queryClient.setQueryData(queryKeys.auth.me, (prev: UserProfile | null | undefined) =>
        prev
          ? { ...prev, letterboxdPendingReconciliationCount: result.pendingReconciliationCount }
          : prev
      );
      if (result.watchedAdded > 0) void invalidateWatched(queryClient);
      else void invalidateWatchlist(queryClient);
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
      void queryClient.invalidateQueries({ queryKey: queryKeys.letterboxd.imports });
    },
    [queryClient]
  );
}
