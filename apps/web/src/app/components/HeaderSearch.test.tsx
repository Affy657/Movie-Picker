import type { ReactNode } from 'react';
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { apiJson } from '@/mocks/apiJson';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { setHomeSearchHidden } from '@/app/pages/home/homeSearchVisibility';
import HeaderSearch from './HeaderSearch';
import CommandPaletteProvider from './commandPalette/CommandPaletteProvider';

const server = setupServer(
  authMeGuestHandler,
  http.get(`${TEST_API_V1}/search`, () =>
    apiJson<'GlobalSearchResponse'>({
      titles: [
        { tmdbId: 438631, mediaType: 'movie', title: 'Dune', year: '2021', posterPath: null },
      ],
      sagas: [],
      groups: [],
      lists: [],
      publicLists: [],
      members: [],
      nights: [
        {
          slug: 'dune-night',
          title: 'Nuit Dune',
          date: '2035-11-20',
          time: '20:30',
          isFinished: false,
        },
      ],
    })
  )
);

beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
afterAll(() => server.close());

function Providers({ children }: Readonly<{ children: ReactNode }>) {
  return <AppTestProviders>{children}</AppTestProviders>;
}

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>;
}

function renderHeaderSearch(path = '/') {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[path]}>
        <CommandPaletteProvider>
          <HeaderSearch />
          <Routes>
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </CommandPaletteProvider>
      </MemoryRouter>
    </Providers>
  );
}

const loupe = () => screen.queryByRole('button', { name: 'Rechercher' });
const field = () =>
  screen.getByRole('searchbox', {
    name: 'Rechercher un film, une soirée, une liste, un membre ou une action',
  });

describe('HeaderSearch', () => {
  afterEach(() => {
    act(() => setHomeSearchHidden(false));
    vi.unstubAllGlobals();
  });

  it.each([
    ['a phone', (query: string) => query.includes('max-width')],
    ['a computer', () => false],
  ])(
    'on %s, shows the loupe on Explorer only once the page search has scrolled away',
    (_, phone) => {
      stubMatchMedia(phone);
      renderHeaderSearch('/');

      expect(loupe()).not.toBeInTheDocument();
      act(() => setHomeSearchHidden(true));
      expect(loupe()).toBeInTheDocument();
      act(() => setHomeSearchHidden(false));
      expect(loupe()).not.toBeInTheDocument();
    }
  );

  it.each([
    ['a phone', (query: string) => query.includes('max-width')],
    ['a computer', () => false],
  ])('on %s, always shows the loupe on the other pages', (_, phone) => {
    stubMatchMedia(phone);
    renderHeaderSearch('/watchlist');

    expect(loupe()).toBeInTheDocument();
  });

  it('opens the search and actions window, field ready', async () => {
    stubMatchMedia(false);
    renderHeaderSearch('/watchlist');

    await userEvent.click(loupe() as HTMLElement);

    expect(await screen.findByRole('dialog', { name: 'Rechercher ou agir' })).toBeInTheDocument();
    await waitFor(() => expect(field()).toHaveFocus());
  });

  it('tells assistive technologies about the keyboard shortcut', () => {
    stubMatchMedia(false);
    renderHeaderSearch('/watchlist');

    expect(loupe()).toHaveAttribute('aria-keyshortcuts', 'Meta+K Control+K');
    expect(loupe()).toHaveAttribute('aria-haspopup', 'dialog');
  });
});
