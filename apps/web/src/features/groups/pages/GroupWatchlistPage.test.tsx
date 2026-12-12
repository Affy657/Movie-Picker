import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import {
  createGroupWatchlistHandlers,
  createWatchlistHandlers,
  TEST_API_V1,
  type MockGroupWatchlist,
  type MockListPerson,
} from '@/mocks/handlers';
import GroupWatchlistPage from './GroupWatchlistPage';

const ALICE: MockListPerson = {
  userId: 'u1',
  handle: 'alice',
  displayName: 'Alice',
  avatarId: null,
  avatarFrame: null,
};
const LEA: MockListPerson = {
  userId: 'u2',
  handle: 'lea',
  displayName: 'Léa Moreau',
  avatarId: null,
  avatarFrame: null,
};

const signedIn = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(buildUserProfile({ userId: 'u1', displayName: 'Alice' }))
);

function film(tmdbId: number, title: string, addedBy: MockListPerson) {
  return { tmdbId, mediaType: 'movie' as const, title, year: '2023', posterPath: null, addedBy };
}

const JEUDIS: MockGroupWatchlist = {
  groupId: 'g1',
  groupName: 'Les jeudis ciné',
  role: 'member',
  items: [film(1, 'Perfect Days', ALICE), film(2, 'Past Lives', LEA)],
};

function renderPage(state?: unknown) {
  render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[{ pathname: '/groupes/g1/a-voir-ensemble', state }]}>
        <Routes>
          <Route path="/groupes/:groupId/a-voir-ensemble" element={<GroupWatchlistPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('GroupWatchlistPage', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });
  afterAll(() => server.close());

  it('shows the list under a link back to its group, with who added each film', async () => {
    server.use(signedIn, ...createWatchlistHandlers([]), ...createGroupWatchlistHandlers([JEUDIS]));

    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'À voir ensemble' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Les jeudis ciné' })).toHaveAttribute(
      'href',
      '/groupes/g1'
    );
    expect(screen.getByText('2 films')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Ajouté par vous' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ajouté par Léa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Piocher un film' })).toBeInTheDocument();
  });

  it('lets a member take out only the films they added', async () => {
    stubHoverCapability();
    localStorage.setItem('watchlist-view', 'list');
    server.use(signedIn, ...createWatchlistHandlers([]), ...createGroupWatchlistHandlers([JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: /plus d.actions pour «\s*past lives\s*»/i })
    );
    expect(screen.queryByRole('menuitem', { name: /retirer « past lives »/i })).toBeNull();
    await user.keyboard('{Escape}');

    await user.click(
      screen.getByRole('button', { name: /plus d.actions pour «\s*perfect days\s*»/i })
    );
    await user.click(
      screen.getByRole('menuitem', { name: 'Retirer «\u00a0Perfect Days\u00a0» de la liste' })
    );

    await waitFor(() => expect(screen.queryByText('Perfect Days')).toBeNull());
    expect(screen.getByText('1 film')).toBeInTheDocument();
  });

  it('lets the creator of the group take out any film', async () => {
    stubHoverCapability();
    localStorage.setItem('watchlist-view', 'list');
    server.use(
      signedIn,
      ...createWatchlistHandlers([]),
      ...createGroupWatchlistHandlers([{ ...JEUDIS, role: 'owner' }])
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole('button', { name: /plus d.actions pour «\s*past lives\s*»/i })
    );

    expect(
      screen.getByRole('menuitem', { name: 'Retirer «\u00a0Past Lives\u00a0» de la liste' })
    ).toBeInTheDocument();
  });

  it('opens the search panel at once when the group page sent the viewer to add a film', async () => {
    server.use(signedIn, ...createWatchlistHandlers([]), ...createGroupWatchlistHandlers([JEUDIS]));

    renderPage({ addFilm: true });

    expect(
      await screen.findByRole('heading', {
        name: 'Ajouter un film à «\u00a0À voir ensemble\u00a0»',
      })
    ).toBeInTheDocument();
  });

  it('invites to fill an empty list', async () => {
    server.use(
      signedIn,
      ...createWatchlistHandlers([]),
      ...createGroupWatchlistHandlers([{ ...JEUDIS, items: [] }])
    );

    renderPage();

    expect(
      await screen.findByText(
        'Notez ici les films que vous voulez voir ensemble. Tout le groupe peut la remplir.'
      )
    ).toBeInTheDocument();
  });

  it('says the list cannot be found for someone outside the group', async () => {
    server.use(signedIn, ...createWatchlistHandlers([]), ...createGroupWatchlistHandlers([]));

    renderPage();

    const alert = await screen.findByText('Groupe introuvable');
    expect(alert).toBeInTheDocument();
    expect(within(document.body).getByRole('link', { name: 'Mes groupes' })).toHaveAttribute(
      'href',
      '/groupes'
    );
  });
});
