import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { TEST_API_V1 } from '@/mocks/handlers';
import { apiJson } from '@/mocks/apiJson';
import { withQueryClient } from '@/test-utils/queryWrapper';
import { buildShowcaseItem } from '@/test-utils/titleItems';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import PosterWall from './PosterWall';

vi.mock('@/shared/hooks/useIsMobile', () => ({ useIsMobile: vi.fn(() => false) }));
vi.mock('@/shared/hooks/useAfterIdle', () => ({ useAfterIdle: () => true }));

const server = setupServer(
  http.get(`${TEST_API_V1}/movies/showcase`, () =>
    apiJson<'MovieShowcaseListResponse'>({
      section: 'trending',
      theme: null,
      items: [
        buildShowcaseItem({
          id: 1,
          title: 'Inception',
          posterPath: 'https://image.tmdb.org/t/p/w500/inception.jpg',
        }),
      ],
      disclaimer: 'TMDB',
      tmdbAttributionUrl: 'https://www.themoviedb.org/',
    })
  )
);

beforeAll(() => server.listen());
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

async function wallSources(): Promise<Set<string>> {
  const { container } = render(withQueryClient(<PosterWall />));
  await waitFor(() => expect(container.querySelector('img')).not.toBeNull());
  return new Set([...container.querySelectorAll('img')].map((img) => img.getAttribute('src') ?? ''));
}

describe('PosterWall', () => {
  it('loads the smallest posters on a phone, where tiles are a few dozen pixels wide', async () => {
    vi.mocked(useIsMobile).mockReturnValue(true);

    expect(await wallSources()).toEqual(new Set(['https://image.tmdb.org/t/p/w92/inception.jpg']));
  });

  it('keeps sharper posters on a wide screen', async () => {
    vi.mocked(useIsMobile).mockReturnValue(false);

    expect(await wallSources()).toEqual(
      new Set(['https://image.tmdb.org/t/p/w154/inception.jpg'])
    );
  });
});
