import type { ReactNode } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http } from 'msw';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { apiJson } from '@/mocks/apiJson';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import HeaderSearch from './HeaderSearch';
import CommandPaletteProvider from './commandPalette/CommandPaletteProvider';
import { setBaseHandlers } from '@/mocks/server';

setBaseHandlers(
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
    vi.unstubAllGlobals();
  });

  it.each([
    ['a phone', (query: string) => query.includes('max-width')],
    ['a tablet', () => false],
  ])('on %s, shows the loupe on every page, Explorer included', (_, screenSize) => {
    stubMatchMedia(screenSize);
    renderHeaderSearch('/');

    expect(loupe()).toBeInTheDocument();
    expect(screen.queryByText('Film, soirée, liste, membre')).not.toBeInTheDocument();
  });

  it('on a large screen, shows a search field with its shortcut, on every page', async () => {
    stubMatchMedia((query) => query.includes('min-width'));
    renderHeaderSearch('/');

    const trigger = screen.getByRole('button', { name: 'Rechercher' });
    expect(trigger).toHaveTextContent('Film, soirée, liste, membre');
    expect(trigger).toHaveTextContent(/Ctrl\s*K/);

    await userEvent.click(trigger);
    expect(await screen.findByRole('dialog', { name: 'Rechercher ou agir' })).toBeInTheDocument();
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
