import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { CalendarDays, Film } from 'lucide-react';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { apiJson } from '@/mocks/apiJson';
import { stubHoverCapability, stubMatchMedia } from '@/test-utils/matchMedia';
import { buildUserProfile } from '@/test-utils/userProfile';
import { forgetRecentPages, recordRecentPage } from '@/shared/commands/recentPages';
import { usePageCommands } from '@/shared/commands/pageCommands';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { PaletteCommand } from '@/shared/commands/paletteCommand';
import CommandPaletteProvider from './CommandPaletteProvider';

const signedInUser = buildUserProfile({ userId: 'u1', handle: 'lea' });
const searchRequests = vi.fn();

const server = setupServer(
  authMeGuestHandler,
  http.get(`${TEST_API_V1}/search`, ({ request }) => {
    const query = new URL(request.url).searchParams.get('q') ?? '';
    searchRequests(query);
    return apiJson<'GlobalSearchResponse'>({
      titles:
        query === 'Dune'
          ? [{ tmdbId: 438631, mediaType: 'movie', title: 'Dune', year: '2021', posterPath: null }]
          : [],
      sagas: [],
      groups: [],
      lists: [],
      publicLists: [],
      members: [],
      nights: [],
    });
  })
);

beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
afterEach(() => {
  server.resetHandlers();
  searchRequests.mockReset();
  forgetRecentPages();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.accent;
  localStorage.clear();
});
afterAll(() => server.close());

function signIn(user = signedInUser) {
  server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(user)));
}

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{`${location.pathname}${location.search}`}</span>;
}

function SignedInProbe() {
  const { user } = useAuth();
  return user ? <span>Compte chargé</span> : null;
}

function PageWithCommands({ commands }: Readonly<{ commands: PaletteCommand[] }>) {
  usePageCommands('Dans cette soirée', commands);
  return <button type="button">Page</button>;
}

function paletteTree({
  path = '/watchlist',
  pageCommands,
}: { path?: string; pageCommands?: PaletteCommand[] } = {}) {
  return (
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <CommandPaletteProvider>
          {pageCommands ? (
            <PageWithCommands commands={pageCommands} />
          ) : (
            <button type="button">Page</button>
          )}
          <SignedInProbe />
          <Routes>
            <Route path="*" element={<LocationProbe />} />
          </Routes>
        </CommandPaletteProvider>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function renderPalette(options: { path?: string; pageCommands?: PaletteCommand[] } = {}) {
  return render(paletteTree(options));
}

function stubResizableScreen(mobile: boolean) {
  const screenSize = { mobile, listeners: new Set<() => void>() };
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return query.includes('max-width') && screenSize.mobile;
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) => screenSize.listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        screenSize.listeners.delete(listener),
    }))
  );
  return (next: boolean) => {
    screenSize.mobile = next;
    for (const listener of [...screenSize.listeners]) listener();
  };
}

const palette = () => screen.queryByRole('dialog', { name: 'Rechercher ou agir' });
const field = () =>
  screen.getByRole('searchbox', {
    name: 'Rechercher un film, une soirée, une liste, un membre ou une action',
  });

async function openWithShortcut() {
  fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
  await waitFor(() => expect(palette()).toBeInTheDocument());
  await waitFor(() => expect(field()).toHaveFocus());
}

async function accountLoaded() {
  await screen.findByText('Compte chargé');
}

function section(name: string) {
  return screen.getByRole('region', { name });
}

describe('CommandPalette', () => {
  it('opens with Cmd+K, field ready, and closes with it again', async () => {
    stubMatchMedia(false);
    renderPalette();

    await openWithShortcut();
    fireEvent.keyDown(field(), { key: 'k', metaKey: true });

    await waitFor(() => expect(palette()).not.toBeInTheDocument());
  });

  it('closes with its close button', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();

    await userEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    await waitFor(() => expect(palette()).not.toBeInTheDocument());
  });

  it('offers the actions and the pages opened recently while the field is empty', async () => {
    stubMatchMedia(false);
    signIn();
    recordRecentPage({ to: '/listes/l1', label: 'À voir avec Léa', kind: 'list' });
    renderPalette();
    await accountLoaded();

    await openWithShortcut();

    expect(
      within(section('Actions')).getByRole('button', { name: 'Créer une soirée' })
    ).toBeInTheDocument();
    expect(
      within(section('Récemment ouvert')).getByRole('link', { name: /À voir avec Léa/ })
    ).toHaveAttribute('href', '/listes/l1');
  });

  it('puts the commands of the page first, under the page label', async () => {
    stubMatchMedia(false);
    const propose = vi.fn();
    renderPalette({
      pageCommands: [{ id: 'propose', label: 'Proposer un film', icon: Film, run: propose }],
    });
    await openWithShortcut();

    expect(
      within(section('Dans cette soirée')).getByRole('button', { name: 'Proposer un film' })
    ).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');

    expect(propose).toHaveBeenCalledOnce();
    await waitFor(() => expect(palette()).not.toBeInTheDocument());
  });

  it('filters the actions on what is typed, without accents, and marks the current one', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();

    await userEvent.keyboard('THE');

    const actions = within(section('Actions'));
    expect(actions.getByRole('button', { name: /Thème du système/ })).toHaveTextContent('Actuel');
    expect(actions.getByRole('button', { name: 'Thème sombre' })).toBeInTheDocument();
    expect(actions.queryByRole('button', { name: 'Créer une soirée' })).not.toBeInTheDocument();
  });

  it('applies a theme with Enter and closes', async () => {
    stubMatchMedia(false);
    signIn();
    const patched = vi.fn();
    server.use(
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        patched(await request.json());
        return apiJson<'UserProfileResponse'>({ ...signedInUser, uiTheme: 'dark' });
      })
    );
    renderPalette();
    await accountLoaded();
    await openWithShortcut();

    await userEvent.keyboard('sombre{Enter}');

    await waitFor(() => expect(palette()).not.toBeInTheDocument());
    expect(document.documentElement.dataset.theme).toBe('dark');
    await waitFor(() => expect(patched).toHaveBeenCalledWith({ uiTheme: 'dark' }));
  });

  it('puts the theme back and says so when the account refuses it', async () => {
    stubMatchMedia(false);
    signIn();
    server.use(http.patch(`${TEST_API_V1}/auth/me`, () => new HttpResponse(null, { status: 500 })));
    renderPalette();
    await accountLoaded();
    await openWithShortcut();

    await userEvent.keyboard('sombre{Enter}');

    expect(await screen.findByText('Réglage non enregistré')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Le thème Sombre n’a pas pu être enregistré, Système a été rétabli. Réessayez.'
      )
    ).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('shows the outcome a command reports once the palette is closed', async () => {
    stubMatchMedia(false);
    renderPalette({
      pageCommands: [
        {
          id: 'copy',
          label: 'Copier le lien de la soirée',
          icon: CalendarDays,
          run: () => Promise.resolve({ title: 'Lien copié', description: 'Collez-le.' }),
        },
      ],
    });
    await openWithShortcut();

    await userEvent.keyboard('copier{Enter}');

    expect(await screen.findByText('Lien copié')).toBeInTheDocument();
    expect(palette()).not.toBeInTheDocument();
  });

  it('keeps at most six actions while typing', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();

    await userEvent.keyboard('couleur');

    expect(within(section('Actions')).getAllByRole('button')).toHaveLength(6);
  });

  it('goes to a page and closes', async () => {
    stubMatchMedia(false);
    signIn();
    renderPalette();
    await openWithShortcut();

    await userEvent.keyboard('mes listes');
    await userEvent.click(within(section('Aller à')).getByRole('link', { name: 'Mes listes' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/listes');
    await waitFor(() => expect(palette()).not.toBeInTheDocument());
  });

  it('offers a visitor to sign in, and no rating scale', async () => {
    stubMatchMedia(false);
    renderPalette({ path: '/films/tendances' });
    await openWithShortcut();

    const actions = within(section('Actions'));
    expect(actions.getByRole('link', { name: 'Se connecter' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Ffilms%2Ftendances'
    );
    expect(actions.getByRole('link', { name: 'Créer un compte' })).toBeInTheDocument();

    await userEvent.keyboard('noter');
    expect(screen.queryByRole('button', { name: /Noter sur/ })).not.toBeInTheDocument();
  });

  it('offers a member the other rating scale', async () => {
    stubMatchMedia(false);
    signIn();
    renderPalette();
    await accountLoaded();
    await openWithShortcut();

    await userEvent.keyboard('noter');

    expect(screen.getByRole('button', { name: 'Noter sur 10' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Noter sur 5' })).not.toBeInTheDocument();
  });

  it('searches from two letters, with the actions above the results', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();

    await userEvent.keyboard('D');
    expect(searchRequests).not.toHaveBeenCalled();

    await userEvent.keyboard('une');
    expect(await screen.findByRole('link', { name: /Dune 2021/ })).toBeInTheDocument();
  });

  it('leads a typed search that no action matches to the results page', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();

    await userEvent.keyboard('Dune{Enter}');

    expect(screen.getByTestId('location')).toHaveTextContent('/films/recherche?q=Dune');
    await waitFor(() => expect(palette()).not.toBeInTheDocument());
  });

  it('says when nothing matches', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();

    await userEvent.keyboard('zqxw');

    expect(await screen.findByText('Rien ne correspond à « zqxw ».')).toBeInTheDocument();
  });

  it('moves from the field to the rows with the arrow keys', async () => {
    stubMatchMedia(false);
    renderPalette();
    await openWithShortcut();
    await userEvent.keyboard('thème');

    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: /Thème du système/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}');
    expect(field()).toHaveFocus();
  });

  it('opens the keyboard shortcuts from a command, on a computer', async () => {
    stubHoverCapability();
    renderPalette();
    await openWithShortcut();

    await userEvent.click(screen.getByRole('button', { name: 'Raccourcis clavier' }));

    expect(await screen.findByRole('dialog', { name: 'Raccourcis clavier' })).toBeInTheDocument();
    expect(palette()).not.toBeInTheDocument();
  });

  it('opens the keyboard shortcuts with a question mark', async () => {
    stubHoverCapability();
    renderPalette();

    act(() => {
      fireEvent.keyDown(document.body, { key: '?' });
    });

    const help = await screen.findByRole('dialog', { name: 'Raccourcis clavier' });
    expect(within(help).getByText('Ouvrir la recherche et les actions')).toBeInTheDocument();
  });

  it('searches a short title on Enter rather than an action that only contains it', async () => {
    stubMatchMedia(false);
    signIn();
    renderPalette();
    await accountLoaded();
    await openWithShortcut();

    await userEvent.keyboard('up');
    expect(within(section('Aller à')).getByRole('link', { name: 'Mes groupes' })).toBeVisible();
    await userEvent.keyboard('{Enter}');

    expect(screen.getByTestId('location')).toHaveTextContent('/films/recherche?q=up');
  });

  it('keeps the commands of the page current while it is open', async () => {
    stubMatchMedia(false);
    const launch = vi.fn();
    const view = renderPalette({
      pageCommands: [{ id: 'draw', label: 'Lancer la roue', icon: Film, run: vi.fn() }],
    });
    await openWithShortcut();

    act(() => {
      view.rerender(
        paletteTree({
          pageCommands: [{ id: 'draw', label: 'Relancer la roue', icon: Film, run: launch }],
        })
      );
    });
    await userEvent.click(screen.getByRole('button', { name: 'Relancer la roue' }));

    expect(launch).toHaveBeenCalledOnce();
  });

  it('says so when an action fails', async () => {
    stubMatchMedia(false);
    renderPalette({
      pageCommands: [
        {
          id: 'copy',
          label: 'Copier le lien',
          icon: CalendarDays,
          run: () => Promise.reject(new Error('refused')),
        },
        {
          id: 'invite',
          label: 'Inviter des amis',
          icon: CalendarDays,
          run: () => {
            throw new Error('broken');
          },
        },
      ],
    });
    await openWithShortcut();

    await userEvent.keyboard('copier{Enter}');
    expect(await screen.findByText('Action impossible')).toBeInTheDocument();

    await openWithShortcut();
    await userEvent.keyboard('inviter{Enter}');
    await waitFor(() => expect(palette()).not.toBeInTheDocument());
    expect(screen.getByText('Action impossible')).toBeInTheDocument();
  });

  it('keeps the accent chosen last when an earlier choice fails late', async () => {
    stubMatchMedia(false);
    signIn();
    let refuseOrange = () => {};
    server.use(
      http.patch(`${TEST_API_V1}/auth/me`, async ({ request }) => {
        const body = (await request.json()) as { accentColor: 'orange' | 'pink' };
        if (body.accentColor === 'orange') {
          await new Promise<void>((resolve) => {
            refuseOrange = resolve;
          });
          return new HttpResponse(null, { status: 500 });
        }
        return apiJson<'UserProfileResponse'>({ ...signedInUser, accentColor: body.accentColor });
      })
    );
    renderPalette();
    await accountLoaded();
    await openWithShortcut();
    await userEvent.keyboard('orange{Enter}');
    await waitFor(() => expect(palette()).not.toBeInTheDocument());
    await openWithShortcut();
    await userEvent.keyboard('rose{Enter}');
    await waitFor(() => expect(document.documentElement.dataset.accent).toBe('pink'));

    await act(async () => {
      refuseOrange();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(document.documentElement.dataset.accent).toBe('pink');
    expect(screen.queryByText('Réglage non enregistré')).not.toBeInTheDocument();
  });

  it('keeps the arrow keys and the field once the window turns into a sheet', async () => {
    const resize = stubResizableScreen(false);
    renderPalette();
    await openWithShortcut();
    await userEvent.keyboard('thème');

    act(() => resize(true));

    await waitFor(() => expect(field()).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: /Thème du système/ })).toHaveFocus();
  });

  it('leaves the page shown out of the pages opened recently, whatever its title slug', async () => {
    stubMatchMedia(false);
    recordRecentPage({ to: '/film/438631', label: 'Dune', kind: 'movie' });
    recordRecentPage({ to: '/listes/l1', label: 'À voir avec Léa', kind: 'list' });
    renderPalette({ path: '/film/438631-dune' });
    await openWithShortcut();

    const recent = within(section('Récemment ouvert'));
    expect(recent.getByRole('link', { name: /À voir avec Léa/ })).toBeInTheDocument();
    expect(recent.queryByRole('link', { name: /Dune/ })).not.toBeInTheDocument();
  });

  it('closes when another page opens', async () => {
    stubMatchMedia(false);
    signIn();
    recordRecentPage({ to: '/listes/l1', label: 'À voir avec Léa', kind: 'list' });
    renderPalette();
    await openWithShortcut();

    await userEvent.click(screen.getByRole('link', { name: /À voir avec Léa/ }));

    expect(screen.getByTestId('location')).toHaveTextContent('/listes/l1');
    await waitFor(() => expect(palette()).not.toBeInTheDocument());
  });
});
