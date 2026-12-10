import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiPath, fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import { queryKeys } from '@/shared/hooks/queryKeys';

export type PopcornScores = ApiSchemas['PopcornScoresResponse'];
export type PopcornPlayer = ApiSchemas['PopcornPlayerResponse'];
export type RecordPopcornScoreBody = ApiSchemas['RecordPopcornScoreRequest'];

const SCORES_PATH = apiPath('users', 'me', 'popcorn-scores');

export function fetchPopcornScores(): Promise<PopcornScores> {
  return fetchApi<PopcornScores>(SCORES_PATH);
}

export function recordPopcornRun(body: RecordPopcornScoreBody): Promise<PopcornScores> {
  return fetchApi<PopcornScores>(SCORES_PATH, { method: 'POST', body: JSON.stringify(body) });
}

export function usePopcornScores(enabled: boolean) {
  return useQuery({ queryKey: queryKeys.popcorn.scores, queryFn: fetchPopcornScores, enabled });
}

export function useRecordPopcornRun() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recordPopcornRun,
    onSuccess: (scores) => queryClient.setQueryData(queryKeys.popcorn.scores, scores),
  });
}
