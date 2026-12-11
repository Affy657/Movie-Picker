import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { setupServer } from 'msw/node';
import { LocaleProvider } from '@/shared/i18n';
import { createTestQueryClient, withQueryClient } from '@/test-utils/queryWrapper';
import { createGroupWatchlistHandlers, MOCK_LIST_OWNER } from '@/mocks/handlers';
import {
  useAddGroupWatchlistItem,
  useGroupWatchlist,
  useGroupWatchlistAvailability,
  useGroupWatchlistMembershipToggle,
  useRemoveGroupWatchlistItem,
} from './useGroupWatchlist';

const perfectDays = {
  tmdbId: 976573,
  mediaType: 'movie' as const,
  title: 'Perfect Days',
  year: '2023',
  posterPath: '/perfect-days.jpg',
};

const sam = { userId: 'u2', handle: 'sam', displayName: 'Sam', avatarId: null };

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

function wrapper({ children }: { children: ReactNode }) {
  return withQueryClient(<LocaleProvider>{children}</LocaleProvider>, createTestQueryClient());
}

function useEditing(groupId: string) {
  return {
    list: useGroupWatchlist(groupId),
    add: useAddGroupWatchlistItem(),
    remove: useRemoveGroupWatchlistItem(),
  };
}

describe('useGroupWatchlist', () => {
  it('adds a title to the list of the group, then removes it', async () => {
    server.use(...createGroupWatchlistHandlers([{ groupId: 'g1', groupName: 'Les jeudis' }]));
    const { result } = renderHook(() => useEditing('g1'), { wrapper });
    await waitFor(() => expect(result.current.list.data?.items).toEqual([]));

    await act(() => result.current.add.mutateAsync({ groupId: 'g1', item: perfectDays }));
    await waitFor(() =>
      expect(result.current.list.data?.items.map((item) => item.title)).toEqual(['Perfect Days'])
    );

    await act(() =>
      result.current.remove.mutateAsync({ groupId: 'g1', tmdbId: 976573, mediaType: 'movie' })
    );
    await waitFor(() => expect(result.current.list.data?.items).toEqual([]));
  });
});

describe('useGroupWatchlistAvailability', () => {
  it('reads where the films of the group list stream', async () => {
    const netflix = { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' as const };
    server.use(
      ...createGroupWatchlistHandlers([
        {
          groupId: 'g1',
          groupName: 'Les jeudis',
          items: [{ ...perfectDays, addedBy: sam }],
          availability: [
            {
              tmdbId: 976573,
              mediaType: 'movie',
              watchProviders: [netflix],
              tmdbWatchPageUrl: null,
              voteAverage: 7.6,
              runtimeMinutes: 124,
            },
          ],
        },
      ])
    );

    const { result } = renderHook(() => useGroupWatchlistAvailability('g1'), { wrapper });

    await waitFor(() => expect(result.current.data?.items[0]?.watchProviders).toEqual([netflix]));
  });

  it('asks again while the platforms of some films are still missing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let calls = 0;
    server.use(
      http.get('*/api/v1/groups/g1/watchlist/availability', () => {
        calls += 1;
        return apiJson<'WatchlistAvailabilityResponse'>({
          items: [],
          partial: calls === 1,
          hasMore: false,
        });
      })
    );
    try {
      const { result } = renderHook(() => useGroupWatchlistAvailability('g1'), { wrapper });
      await waitFor(() => expect(result.current.data?.partial).toBe(true));

      await vi.advanceTimersByTimeAsync(2000);

      await waitFor(() => expect(result.current.data?.partial).toBe(false));
      expect(calls).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks nothing without a group', () => {
    const { result } = renderHook(() => useGroupWatchlistAvailability(undefined), { wrapper });

    expect(result.current.fetchStatus).toBe('idle');
  });
});

describe('useGroupWatchlistMembershipToggle', () => {
  it('ticks the groups whose list holds the title, and counts them', async () => {
    server.use(
      ...createGroupWatchlistHandlers([
        { groupId: 'g1', groupName: 'Les jeudis', items: [perfectDays] },
        { groupId: 'g2', groupName: 'Famille' },
      ])
    );

    const { result } = renderHook(() => useGroupWatchlistMembershipToggle(perfectDays, true), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.groups.map((group) => [group.groupName, group.containsMovie])).toEqual([
      ['Famille', false],
      ['Les jeudis', true],
    ]);
    expect(result.current.count).toBe(1);
  });

  it('adds the title to a group list at once, and keeps it ticked', async () => {
    server.use(...createGroupWatchlistHandlers([{ groupId: 'g2', groupName: 'Famille' }]));
    const { result } = renderHook(() => useGroupWatchlistMembershipToggle(perfectDays, true), {
      wrapper,
    });
    await waitFor(() => expect(result.current.groups).toHaveLength(1));

    act(() => result.current.toggle('g2'));

    await waitFor(() => expect(result.current.groups[0]?.containsMovie).toBe(true));
    await waitFor(() => expect(result.current.groups[0]?.itemCount).toBe(1));
    expect(result.current.count).toBe(1);
  });

  it('unticks the group again and says why when the title belongs to someone else', async () => {
    server.use(
      ...createGroupWatchlistHandlers(
        [{ groupId: 'g1', groupName: 'Les jeudis', items: [{ ...perfectDays, addedBy: sam }] }],
        { viewer: MOCK_LIST_OWNER }
      )
    );
    const { result } = renderHook(() => useGroupWatchlistMembershipToggle(perfectDays, true), {
      wrapper,
    });
    await waitFor(() => expect(result.current.groups[0]?.containsMovie).toBe(true));

    act(() => result.current.toggle('g1'));

    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.groups[0]?.containsMovie).toBe(true);
  });
});
