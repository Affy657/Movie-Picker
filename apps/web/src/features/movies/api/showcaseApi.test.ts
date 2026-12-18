import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchApi } from '@/shared/api/client';
import { fetchMovieShowcase, showcaseQueryKey } from '@/features/movies/api/showcaseApi';

vi.mock('@/shared/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/client')>()),
  fetchApi: vi.fn(),
}));

const mockFetchApi = vi.mocked(fetchApi);

beforeEach(() => {
  mockFetchApi.mockReset();
});

describe('director showcase', () => {
  it('asks the films a person directed', async () => {
    mockFetchApi.mockResolvedValue({ section: 'director', items: [{ id: 329865 }] });

    const res = await fetchMovieShowcase({ section: 'director', personId: 137427 });

    expect(mockFetchApi).toHaveBeenCalledWith(
      '/movies/showcase?section=director&personId=137427',
      undefined
    );
    expect(res.items).toEqual([{ id: 329865 }]);
  });

  it('caches each director apart', () => {
    expect(showcaseQueryKey({ section: 'director', personId: 1 })).not.toEqual(
      showcaseQueryKey({ section: 'director', personId: 2 })
    );
  });
});

describe('discover showcase', () => {
  it('asks for every filter of the home page at once', async () => {
    mockFetchApi.mockResolvedValue({ section: 'discover', items: [] });

    await fetchMovieShowcase({
      section: 'discover',
      genreIds: [27],
      provider: 'netflix',
      decade: '1990',
      recent: true,
      sort: 'top-rated',
    });

    expect(mockFetchApi).toHaveBeenCalledWith(
      '/movies/showcase?section=discover&genreIds=27&provider=netflix&decade=1990&recent=true&sort=top-rated',
      undefined
    );
  });

  it('caches each decade, recency and order apart', () => {
    const base = { section: 'discover', genreIds: [27] } as const;
    const keys = [
      showcaseQueryKey(base),
      showcaseQueryKey({ ...base, decade: '1990' }),
      showcaseQueryKey({ ...base, recent: true }),
      showcaseQueryKey({ ...base, sort: 'top-rated' }),
    ].map((key) => JSON.stringify(key));

    expect(new Set(keys).size).toBe(4);
  });
});
