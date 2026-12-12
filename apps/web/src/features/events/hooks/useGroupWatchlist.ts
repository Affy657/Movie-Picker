import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  addGroupWatchlistItem,
  fetchGroupSharedWishes,
  fetchGroupWatchlist,
  fetchGroupWatchlistAvailability,
  fetchMyGroupWatchlists,
  removeGroupWatchlistItem,
  type GroupSharedWish,
  type GroupWatchlistSummary,
} from '@/features/events/api/groupWatchlistApi';
import { availabilityRetryDelay } from '@/features/movies/hooks/useWatchlist';
import { getErrorMessage } from '@/shared/api/apiError';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import type { AddTitleBody, MovieMediaType } from '@/shared/types/movie';

interface GroupWatchlistChange {
  tmdbId: number;
  mediaType: MovieMediaType;
  inGroupWatchlist: boolean;
}

function refreshGroupWatchlist(
  queryClient: QueryClient,
  groupId: string,
  change: GroupWatchlistChange
): Promise<void> {
  const sharedWishes = queryKeys.groups.sharedWishes(groupId);
  queryClient.setQueryData<GroupSharedWish[]>(sharedWishes, (wishes) =>
    wishes?.map((wish) =>
      wish.tmdbId === change.tmdbId && wish.mediaType === change.mediaType
        ? { ...wish, inGroupWatchlist: change.inGroupWatchlist }
        : wish
    )
  );
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.groups.watchlist(groupId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.groups.watchlistsAll }),
    queryClient.invalidateQueries({ queryKey: sharedWishes, refetchType: 'none' }),
  ]).then(() => undefined);
}

export function useGroupWatchlist(groupId: string | undefined, { enabled = true } = {}) {
  const id = groupId ?? '';
  return useQuery({
    queryKey: queryKeys.groups.watchlist(id),
    queryFn: ({ signal }) => fetchGroupWatchlist(id, signal),
    enabled: enabled && !!groupId,
  });
}

export function useGroupSharedWishes(groupId: string) {
  return useQuery({
    queryKey: queryKeys.groups.sharedWishes(groupId),
    queryFn: ({ signal }) => fetchGroupSharedWishes(groupId, signal),
    enabled: !!groupId,
  });
}

const AVAILABILITY_STALE_MS = 60 * 60 * 1000;

export function useGroupWatchlistAvailability(
  groupId: string | undefined,
  { enabled = true } = {}
) {
  const id = groupId ?? '';
  return useQuery({
    queryKey: queryKeys.groups.watchlistAvailability(id),
    queryFn: ({ signal }) => fetchGroupWatchlistAvailability(id, signal),
    enabled: enabled && !!groupId,
    staleTime: AVAILABILITY_STALE_MS,
    refetchInterval: (query) =>
      query.state.data?.partial
        ? availabilityRetryDelay(Math.max(0, query.state.dataUpdateCount - 1))
        : false,
  });
}

export function useAddGroupWatchlistItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ groupId, item }: { groupId: string; item: AddTitleBody }) =>
      addGroupWatchlistItem(groupId, item),
    onSuccess: (_item, { groupId, item }) =>
      refreshGroupWatchlist(queryClient, groupId, {
        tmdbId: item.tmdbId,
        mediaType: item.mediaType ?? 'movie',
        inGroupWatchlist: true,
      }),
  });
}

export function useRemoveGroupWatchlistItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      groupId,
      tmdbId,
      mediaType,
    }: {
      groupId: string;
      tmdbId: number;
      mediaType: MovieMediaType;
    }) => removeGroupWatchlistItem(groupId, tmdbId, mediaType),
    onSuccess: (_result, { groupId, tmdbId, mediaType }) =>
      refreshGroupWatchlist(queryClient, groupId, { tmdbId, mediaType, inGroupWatchlist: false }),
  });
}

const NO_GROUPS: GroupWatchlistSummary[] = [];

interface GroupMembershipChange {
  groupId: string;
  add: boolean;
}

function withGroupMembership(
  groups: GroupWatchlistSummary[] | undefined,
  change: GroupMembershipChange
) {
  return groups?.map((group) =>
    group.groupId === change.groupId
      ? {
          ...group,
          containsMovie: change.add,
          itemCount: Math.max(0, group.itemCount + (change.add ? 1 : -1)),
        }
      : group
  );
}

export function useGroupWatchlistMembershipToggle(item: AddTitleBody, enabled: boolean) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const mediaType = item.mediaType ?? 'movie';
  const queryKey = queryKeys.groups.watchlistsContaining(item.tmdbId, mediaType);
  const [error, setError] = useState<string | null>(null);
  const memberships = useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchMyGroupWatchlists({ tmdbId: item.tmdbId, mediaType }, signal),
    enabled,
  });
  const groups = useMemo(
    () =>
      [...(memberships.data ?? NO_GROUPS)].sort((a, b) => a.groupName.localeCompare(b.groupName)),
    [memberships.data]
  );

  const mutationKey = [...queryKey, 'membership'];
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: ({ groupId, add }: GroupMembershipChange) =>
      add
        ? addGroupWatchlistItem(groupId, item).then(() => undefined)
        : removeGroupWatchlistItem(groupId, item.tmdbId, mediaType),
    onMutate: async (change: GroupMembershipChange) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<GroupWatchlistSummary[]>(queryKey, (current) =>
        withGroupMembership(current, change)
      );
    },
    onError: (err, change) => {
      queryClient.setQueryData<GroupWatchlistSummary[]>(queryKey, (current) =>
        withGroupMembership(current, { groupId: change.groupId, add: !change.add })
      );
      setError(
        getErrorMessage(err, t(change.add ? 'lists.page.addError' : 'lists.page.removeError'))
      );
    },
    onSettled: async (_result, error, change) => {
      if (queryClient.isMutating({ mutationKey }) === 1) {
        await refreshGroupWatchlist(queryClient, change.groupId, {
          tmdbId: item.tmdbId,
          mediaType,
          inGroupWatchlist: error ? !change.add : change.add,
        });
      }
    },
  });

  const toggle = (groupId: string) => {
    const group = groups.find((candidate) => candidate.groupId === groupId);
    if (!group) return;
    setError(null);
    mutate({ groupId, add: !group.containsMovie });
  };

  return {
    groups,
    isLoading: memberships.isPending && enabled,
    isError: memberships.isError,
    count: groups.filter((group) => group.containsMovie).length,
    error,
    toggle,
    retry: () => void memberships.refetch(),
  };
}
