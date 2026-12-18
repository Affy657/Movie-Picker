import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildWatchedMovie } from '@/test-utils/titleItems';
import { createTestQueryClient } from '@/test-utils/queryWrapper';
import { TEST_API_V1, mockWatchlistItem } from '@/mocks/handlers';
import {
  useFriendsWatchedRow,
  useRecommendationSeed,
  useRecommendationSeeds,
  useWatchlistRow,
} from '@/app/pages/home/usePersonalRows';
import { server } from '@/mocks/server';
import { setBaseHandlers } from '@/mocks/server';

const matrixToWatch = mockWatchlistItem({
  tmdbId: 603,
  title: 'Matrix',
  year: '1999',
  createdAt: '2026-01-01T00:00:00Z',
});

const matrixWatched = buildWatchedMovie({
  tmdbId: 603,
  title: 'Matrix',
  year: '1999',
  watchedAt: '2026-01-02T00:00:00Z',
});

function freshWrapper() {
  const client = createTestQueryClient();
  return function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('home personal rows once the account is gone', () => {
  setBaseHandlers(
    http.get(`${TEST_API_V1}/watchlist`, () =>
      apiJson<'WatchlistResponse'>({ items: [matrixToWatch], total: 1, hasMore: false })
    ),
    http.get(`${TEST_API_V1}/users/me/following-watched-movies`, () =>
      apiJson<'UserWatchedMoviesResponse'>({ items: [matrixWatched], total: null, hasMore: false })
    ),
    http.get(`${TEST_API_V1}/users/me/watched-movies`, () =>
      apiJson<'UserWatchedMoviesResponse'>({ items: [matrixWatched], total: null, hasMore: false })
    )
  );

  it('drops the cached watchlist movies when the row is disabled', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useWatchlistRow(enabled), {
      initialProps: { enabled: true },
      wrapper: freshWrapper(),
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    rerender({ enabled: false });

    expect(result.current.items).toEqual([]);
  });

  it('drops the cached friends movies when the row is disabled', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useFriendsWatchedRow(enabled), {
      initialProps: { enabled: true },
      wrapper: freshWrapper(),
    });
    await waitFor(() => expect(result.current.items).toHaveLength(1));

    rerender({ enabled: false });

    expect(result.current.items).toEqual([]);
  });

  it('drops the cached recommendation seed when it is disabled', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useRecommendationSeed(enabled), {
      initialProps: { enabled: true },
      wrapper: freshWrapper(),
    });
    await waitFor(() => expect(result.current.seedTmdbId).toBe(603));
    expect(result.current.seedMediaType).toBe('movie');

    rerender({ enabled: false });

    expect(result.current.seedTmdbId).toBeUndefined();
    expect(result.current.seedTitle).toBeUndefined();
  });

  it('takes up to three distinct recent films as recommendation seeds', async () => {
    server.use(
      http.get(`${TEST_API_V1}/users/me/watched-movies`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('take')).toBe('3');
        return apiJson<'UserWatchedMoviesResponse'>({
          items: [
            matrixWatched,
            buildWatchedMovie({ tmdbId: 603, title: 'Matrix', watchedAt: '2026-01-01T00:00:00Z' }),
            buildWatchedMovie({ tmdbId: 27205, title: 'Inception' }),
          ],
          total: null,
          hasMore: false,
        });
      })
    );
    const { result, rerender } = renderHook(({ enabled }) => useRecommendationSeeds(enabled), {
      initialProps: { enabled: true },
      wrapper: freshWrapper(),
    });
    await waitFor(() => expect(result.current.seeds).toHaveLength(2));
    expect(result.current.seeds).toEqual([
      { tmdbId: 603, mediaType: 'movie', title: 'Matrix' },
      { tmdbId: 27205, mediaType: 'movie', title: 'Inception' },
    ]);

    rerender({ enabled: false });

    expect(result.current.seeds).toEqual([]);
  });
});
