import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { TEST_API_V1 } from '@/mocks/handlers';
import { server } from '@/mocks/server';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import type { MovieLibraryActions } from '@/features/movies/components/MovieBrowseCard';
import type { ShowcaseItem } from '@/features/movies/api/showcaseApi';
import { buildShowcaseItem } from '@/test-utils/titleItems';
import HomeFeed from './HomeFeed';
import { FIRST_LOT_SIZE, LOT_SIZE, type HomeRowPlan } from './homeFeedPlan';
import type { HomeFilters } from './homeFilters';

function item(id: number, title: string): ShowcaseItem {
  return buildShowcaseItem({ id, title });
}

function themeRows(count: number): HomeRowPlan[] {
  return Array.from({ length: count }, (_, index) => ({
    kind: 'showcase',
    key: `row-${index}`,
    query: { section: 'discover', genreIds: [index + 1] },
    heading: () => `Rangée ${index + 1}`,
    format: 'medium',
  }));
}

let sentinelObservers: Array<{
  callback: (entries: Partial<IntersectionObserverEntry>[]) => void;
  targets: Element[];
}> = [];

function stubObservers() {
  sentinelObservers = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      targets: Element[] = [];
      constructor(public callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
        sentinelObservers.push(this);
      }
      observe(target: Element) {
        this.targets.push(target);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }
  );
  vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
    callback();
    return 1;
  });
  vi.stubGlobal('cancelIdleCallback', vi.fn());
}

async function revealSentinel() {
  await act(async () => {
    for (const observer of sentinelObservers) {
      const targets = observer.targets.filter((target) =>
        target.matches('[data-testid="home-feed-sentinel"]')
      );
      if (targets.length > 0) {
        observer.callback(targets.map((target) => ({ target, isIntersecting: true })));
      }
    }
  });
}

const library: MovieLibraryActions = {
  hasHover: false,
  isLoggedIn: false,
  has: () => false,
  toggle: vi.fn(),
  propose: vi.fn(),
};

function renderFeed(plan: HomeRowPlan[], filters: HomeFilters = {}, changeFilters = vi.fn()) {
  render(
    <AppTestProviders>
      <MemoryRouter>
        <HomeFeed
          plan={plan}
          library={library}
          openDetails={vi.fn()}
          filters={filters}
          changeFilters={changeFilters}
        />
      </MemoryRouter>
    </AppTestProviders>
  );
  return changeFilters;
}

function serveDiscover(countFor: (genre: number) => number) {
  const requested: number[] = [];
  server.use(
    http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
      const genre = Number(new URL(request.url).searchParams.get('genreIds') ?? '0');
      requested.push(genre);
      return apiJson<'MovieShowcaseListResponse'>({
        section: 'discover',
        theme: null,
        items: Array.from({ length: countFor(genre) }, (_, index) =>
          item(genre * 100 + index, `Film ${genre}.${index + 1}`)
        ),
        disclaimer: 'TMDB',
        tmdbAttributionUrl: '',
      });
    })
  );
  return requested;
}

describe('HomeFeed', () => {
  beforeEach(() => {
    stubObservers();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds a first lot of rows, then one more lot each time the end comes close', async () => {
    const requested = serveDiscover(() => 8);
    renderFeed(themeRows(20));

    await screen.findByText('Film 1.1');
    await waitFor(() => expect(requested).toHaveLength(FIRST_LOT_SIZE));
    expect(screen.queryByText(`Rangée ${FIRST_LOT_SIZE + 1}`)).not.toBeInTheDocument();

    await revealSentinel();
    await waitFor(() => expect(requested).toHaveLength(FIRST_LOT_SIZE + LOT_SIZE));
    expect(await screen.findByText(`Rangée ${FIRST_LOT_SIZE + LOT_SIZE}`)).toBeInTheDocument();
  });

  it('stops asking for more once every planned row is built', async () => {
    serveDiscover(() => 8);
    renderFeed(themeRows(FIRST_LOT_SIZE));

    await screen.findByText(`Rangée ${FIRST_LOT_SIZE}`);
    expect(screen.queryByTestId('home-feed-sentinel')).not.toBeInTheDocument();
  });

  it('hides a row with too few films to fill it', async () => {
    serveDiscover((genre) => (genre === 2 ? 3 : 8));
    renderFeed(themeRows(3));

    await screen.findByText('Film 3.1');
    expect(screen.queryByRole('heading', { name: 'Rangée 2' })).not.toBeInTheDocument();
    expect(screen.queryByText('Film 2.1')).not.toBeInTheDocument();
  });

  it('offers to clear the filters when nothing matches them', async () => {
    serveDiscover(() => 0);
    const changeFilters = renderFeed(
      [
        {
          kind: 'top10',
          key: 'top10',
          query: { section: 'discover', genreIds: [37], provider: 'apple-tv-plus' },
          heading: () => 'Top 10',
        },
      ],
      { genre: 37, provider: 'apple-tv-plus' }
    );

    expect(await screen.findByText('Aucun film pour ces filtres')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Effacer les filtres' }));
    expect(changeFilters).toHaveBeenCalledWith({});
  });
});
