import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchApi } from '@/shared/api/client';
import {
  addGroupWatchlistItem,
  fetchGroupWatchlist,
  fetchMyGroupWatchlists,
  removeGroupWatchlistItem,
} from '@/features/events/api/groupWatchlistApi';

vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  fetchApi: vi.fn(),
}));

const mockFetchApi = vi.mocked(fetchApi);

const movie = {
  tmdbId: 976573,
  mediaType: 'movie' as const,
  title: 'Perfect Days',
  year: '2023',
  posterPath: null,
};

beforeEach(() => {
  mockFetchApi.mockReset();
});

describe('fetchGroupWatchlist', () => {
  it('reads the list of a group, a missing items array being an empty list', async () => {
    mockFetchApi.mockResolvedValue({ groupId: 'g1', groupName: 'Les jeudis', role: 'member' });
    const controller = new AbortController();

    const list = await fetchGroupWatchlist('g1', controller.signal);

    expect(mockFetchApi).toHaveBeenCalledWith('/groups/g1/watchlist', {
      signal: controller.signal,
    });
    expect(list).toEqual({ groupId: 'g1', groupName: 'Les jeudis', role: 'member', items: [] });
  });
});

describe('fetchMyGroupWatchlists', () => {
  it('reads the lists of every group, or asks which ones hold a title', async () => {
    mockFetchApi.mockResolvedValue({ items: [{ groupId: 'g1', groupName: 'Les jeudis' }] });

    expect(await fetchMyGroupWatchlists()).toEqual([{ groupId: 'g1', groupName: 'Les jeudis' }]);
    await fetchMyGroupWatchlists({ tmdbId: 1399, mediaType: 'tv' });

    expect(mockFetchApi).toHaveBeenNthCalledWith(1, '/groups/watchlists', { signal: undefined });
    expect(mockFetchApi).toHaveBeenNthCalledWith(2, '/groups/watchlists?tmdbId=1399&mediaType=tv', {
      signal: undefined,
    });
  });

  it('reads a missing items array as no list', async () => {
    mockFetchApi.mockResolvedValue(null);

    expect(await fetchMyGroupWatchlists()).toEqual([]);
  });
});

describe('group watchlist items', () => {
  it('adds a title and gets back the stored one', async () => {
    mockFetchApi.mockResolvedValue({ ...movie, createdAt: '2026-11-29T20:00:00Z' });

    const added = await addGroupWatchlistItem('g1', movie);

    expect(mockFetchApi).toHaveBeenCalledWith('/groups/g1/watchlist/items', {
      method: 'POST',
      body: JSON.stringify(movie),
    });
    expect(added.title).toBe('Perfect Days');
  });

  it('removes a title of the given media type', async () => {
    mockFetchApi.mockResolvedValue(undefined);

    await removeGroupWatchlistItem('g1', 1399, 'tv');

    expect(mockFetchApi).toHaveBeenCalledWith('/groups/g1/watchlist/items/1399?mediaType=tv', {
      method: 'DELETE',
    });
  });
});
