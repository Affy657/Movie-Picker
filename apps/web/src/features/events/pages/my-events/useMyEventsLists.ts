import { useEffect, useMemo } from 'react';
import { infiniteQueryOptions, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { fetchMyEventsList } from '@/features/events/api/eventsApi';
import type { MyEventsListResponse, MyEventSummary } from '@/features/events/types';
import { ApiError } from '@/shared/api/apiError';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { normalizeMyEventLifecycle } from '@/shared/utils/myEventLifecycle';

function isPendingEvent(ev: MyEventSummary): boolean {
  return normalizeMyEventLifecycle(ev.lifecycle) === 'pending';
}

export function flattenEvents(pages: MyEventsListResponse[] | undefined): MyEventSummary[] {
  return pages?.flatMap((p) => p.events) ?? [];
}

function nextPageOffset(
  lastPage: MyEventsListResponse,
  allPages: MyEventsListResponse[]
): number | undefined {
  if (!lastPage?.hasMore) return undefined;
  return allPages.reduce((sum, p) => sum + p.events.length, 0);
}

export function activeEventsQueryOptions(enabled: boolean) {
  return infiniteQueryOptions({
    queryKey: queryKeys.myEvents.active,
    queryFn: ({ pageParam }: { pageParam: number }) => fetchMyEventsList('active', pageParam),
    initialPageParam: 0,
    getNextPageParam: nextPageOffset,
    enabled,
    retry: false,
  });
}

export function finishedEventsQueryOptions(enabled: boolean) {
  return infiniteQueryOptions({
    queryKey: queryKeys.myEvents.finished(''),
    queryFn: ({ pageParam }: { pageParam: number }) => fetchMyEventsList('finished', pageParam),
    initialPageParam: 0,
    getNextPageParam: nextPageOffset,
    enabled,
    retry: false,
  });
}

interface MyEventsListsOptions {
  enabled: boolean;
}

export function useMyEventsLists({ enabled }: MyEventsListsOptions) {
  const queryClient = useQueryClient();

  const activeQuery = useInfiniteQuery(activeEventsQueryOptions(enabled));

  const historyQuery = useInfiniteQuery(finishedEventsQueryOptions(enabled));

  const sessionExpired =
    enabled &&
    activeQuery.isError &&
    ApiError.is(activeQuery.error) &&
    activeQuery.error.code === 401;
  useEffect(() => {
    if (!sessionExpired) return;
    queryClient.setQueryData(queryKeys.auth.me, null);
    void queryClient.invalidateQueries({ queryKey: queryKeys.auth.me });
  }, [sessionExpired, queryClient]);

  const activeEvents = useMemo(() => flattenEvents(activeQuery.data?.pages), [activeQuery.data]);
  const historyEvents = useMemo(() => flattenEvents(historyQuery.data?.pages), [historyQuery.data]);
  const pendingEvents = useMemo(() => activeEvents.filter(isPendingEvent), [activeEvents]);
  const upcomingEvents = useMemo(
    () => activeEvents.filter((e) => !isPendingEvent(e)),
    [activeEvents]
  );

  const firstPage = activeQuery.data?.pages[0] ?? historyQuery.data?.pages[0];

  return {
    activeQuery,
    historyQuery,
    activeEvents,
    historyEvents,
    pendingEvents,
    upcomingEvents,
    totalActive: firstPage?.totalActive ?? 0,
    totalFinished: firstPage?.totalFinished ?? 0,
  };
}
