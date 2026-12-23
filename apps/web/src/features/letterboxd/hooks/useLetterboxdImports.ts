import { useQuery, useQueryClient, type Query } from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  fetchLetterboxdImports,
  type LetterboxdImport,
  type LetterboxdImports,
} from '@/features/letterboxd/api/letterboxdApi';
import { LETTERBOXD_IMPORT_POLL_MS } from '@/features/letterboxd/utils/importPolling';
import { hasActiveImport } from '@/features/letterboxd/utils/importProgress';
import { pollIntervalAfterFailures } from '@/shared/api/retryPolicy';
import { queryKeys } from '@/shared/hooks/queryKeys';

type EnabledWhen = boolean | 'active';

function isEnabled(when: EnabledWhen, imports: LetterboxdImports | undefined): boolean {
  return when === 'active' ? hasActiveImport(imports) : when;
}

export function useLetterboxdImports(when: EnabledWhen): LetterboxdImports | undefined {
  return useQuery({
    queryKey: queryKeys.letterboxd.imports,
    queryFn: ({ signal }) => fetchLetterboxdImports(signal),
    enabled: (query: Query<LetterboxdImports>) => isEnabled(when, query.state.data),
    staleTime: 0,
    refetchInterval: (query) =>
      pollIntervalAfterFailures(
        hasActiveImport(query.state.data) ? LETTERBOXD_IMPORT_POLL_MS : false,
        query
      ),
  }).data;
}

export function useFollowLetterboxdImport(): (started: LetterboxdImport) => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    async (started) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.letterboxd.imports });
      queryClient.setQueryData<LetterboxdImports>(queryKeys.letterboxd.imports, (known) => ({
        sync: known?.sync ?? null,
        export: known?.export ?? null,
        watchedFileImported: known?.watchedFileImported ?? false,
        [started.kind]: started,
      }));
    },
    [queryClient]
  );
}
