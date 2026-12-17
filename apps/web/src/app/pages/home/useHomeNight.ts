import { useInfiniteQuery } from '@tanstack/react-query';
import {
  activeEventsQueryOptions,
  finishedEventsQueryOptions,
  flattenEvents,
} from '@/features/events/pages/my-events/useMyEventsLists';
import { pickActiveHomeNight, pickFinishedHomeNight } from './homeNight';

export function useHomeNight(enabled: boolean) {
  const activeQuery = useInfiniteQuery(activeEventsQueryOptions(enabled));
  const active = enabled ? pickActiveHomeNight(flattenEvents(activeQuery.data?.pages)) : null;
  const needsFinished = enabled && activeQuery.isSuccess && active === null;
  const finishedQuery = useInfiniteQuery(finishedEventsQueryOptions(needsFinished));
  const finished = needsFinished
    ? pickFinishedHomeNight(flattenEvents(finishedQuery.data?.pages))
    : null;
  return {
    event: active ?? finished,
    isPending: enabled && (activeQuery.isPending || (needsFinished && finishedQuery.isPending)),
  };
}
