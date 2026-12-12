import { apiPath, fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import type { AddTitleBody, MovieMediaType } from '@/shared/types/movie';

export type GroupWatchlist = ApiSchemas['FriendGroupWatchlistResponse'];

export type GroupWatchlistItem = ApiSchemas['MovieListItemResponse'];

export type GroupWatchlistSummary = ApiSchemas['FriendGroupWatchlistSummaryResponse'];

export interface GroupWatchlistRef {
  tmdbId: number;
  mediaType: MovieMediaType;
}

type GroupWatchlistsResponse = ApiSchemas['FriendGroupWatchlistsResponse'];

export type GroupWatchlistAvailability = ApiSchemas['WatchlistAvailabilityResponse'];

export type GroupSharedWish = ApiSchemas['FriendGroupSharedWishResponse'];

type GroupSharedWishesResponse = ApiSchemas['FriendGroupSharedWishesResponse'];

export async function fetchGroupWatchlist(
  groupId: string,
  signal?: AbortSignal
): Promise<GroupWatchlist> {
  const list = await fetchApi<GroupWatchlist>(apiPath('groups', groupId, 'watchlist'), { signal });
  return { ...list, items: Array.isArray(list.items) ? list.items : [] };
}

export async function fetchGroupSharedWishes(
  groupId: string,
  signal?: AbortSignal
): Promise<GroupSharedWish[]> {
  const response = await fetchApi<GroupSharedWishesResponse | null>(
    apiPath('groups', groupId, 'shared-wishes'),
    { signal }
  );
  return Array.isArray(response?.items) ? response.items : [];
}

export async function fetchGroupWatchlistAvailability(
  groupId: string,
  signal?: AbortSignal
): Promise<GroupWatchlistAvailability> {
  const availability = await fetchApi<GroupWatchlistAvailability>(
    apiPath('groups', groupId, 'watchlist', 'availability'),
    { signal }
  );
  return { ...availability, items: Array.isArray(availability.items) ? availability.items : [] };
}

export async function fetchMyGroupWatchlists(
  containing?: GroupWatchlistRef,
  signal?: AbortSignal
): Promise<GroupWatchlistSummary[]> {
  const path = containing
    ? (`/groups/watchlists?${new URLSearchParams({
        tmdbId: String(containing.tmdbId),
        mediaType: containing.mediaType,
      }).toString()}` as const)
    : '/groups/watchlists';
  const response = await fetchApi<GroupWatchlistsResponse | null>(path, { signal });
  return Array.isArray(response?.items) ? response.items : [];
}

export function addGroupWatchlistItem(
  groupId: string,
  body: AddTitleBody
): Promise<GroupWatchlistItem> {
  return fetchApi<GroupWatchlistItem>(apiPath('groups', groupId, 'watchlist', 'items'), {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function removeGroupWatchlistItem(
  groupId: string,
  tmdbId: number,
  mediaType: MovieMediaType
): Promise<void> {
  const params = new URLSearchParams({ mediaType });
  await fetchApi(
    `${apiPath('groups', groupId, 'watchlist', 'items', tmdbId)}?${params.toString()}`,
    {
      method: 'DELETE',
    }
  );
}
