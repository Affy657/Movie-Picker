import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { buildUserProfile } from '@/test-utils/userProfile';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import {
  createGroupsHandlers,
  TEST_API_V1,
  type MockGroup,
  type MockListPerson,
} from '@/mocks/handlers';
import GroupSharedWishesPage from './GroupSharedWishesPage';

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

function wish(tmdbId: number, title: string, inGroupWatchlist = false) {
  return {
    tmdbId,
    mediaType: 'movie' as const,
    title,
    year: '2023',
    posterPath: null,
    voteAverage: 7.4,
    runtimeMinutes: 110,
    genreIds: [18],
    memberIds: ['u1', 'u2'],
    inGroupWatchlist,
  };
}

const JEUDIS: MockGroup = {
  id: 'g1',
  name: 'Les jeudis ciné',
  role: 'member',
  owner: LEA,
  members: [{ ...LEA, role: 'owner' }, ALICE],
};

function renderPage() {
  render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/groupes/g1/envies-communes']}>
        <Routes>
          <Route path="/groupes/:groupId/envies-communes" element={<GroupSharedWishesPage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('GroupSharedWishesPage', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
  });
  afterAll(() => server.close());

  it('lists every shared wish under a link back to its group', async () => {
    const wishes = Array.from({ length: 12 }, (_, index) => wish(index + 1, `Envie ${index + 1}`));
    server.use(signedIn, ...createGroupsHandlers([{ ...JEUDIS, sharedWishes: wishes }]));

    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Envies communes' })
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Les jeudis ciné' })).toHaveAttribute(
      'href',
      '/groupes/g1'
    );
    expect(await screen.findAllByRole('link', { name: /^Envie/ })).toHaveLength(12);
    expect(screen.getByText('12 films')).toBeInTheDocument();
  });

  it('adds a wish to the group list from the page', async () => {
    let added: unknown = null;
    server.use(
      signedIn,
      http.post(`${TEST_API_V1}/groups/g1/watchlist/items`, async ({ request }) => {
        added = await request.json();
        return new HttpResponse(null, { status: 201 });
      }),
      ...createGroupsHandlers([
        { ...JEUDIS, sharedWishes: [wish(1, 'Aftersun'), wish(2, 'Past Lives', true)] },
      ])
    );
    const user = userEvent.setup();
    renderPage();

    const list = await screen.findByRole('list');
    const [aftersun, pastLives] = await within(list).findAllByRole('listitem');
    expect(pastLives).toHaveTextContent('Dans la liste');
    await user.click(
      within(aftersun!).getByRole('button', { name: 'Ajouter Aftersun à la liste du groupe' })
    );

    await waitFor(() => expect(added).toMatchObject({ tmdbId: 1, title: 'Aftersun' }));
    expect(await within(aftersun!).findByText('Dans la liste')).toBeInTheDocument();
  });

  it('says when no film is shared yet', async () => {
    server.use(signedIn, ...createGroupsHandlers([JEUDIS]));

    renderPage();

    expect(await screen.findByText('Aucune envie commune pour l’instant.')).toBeInTheDocument();
  });

  it('offers to try again when the wishes do not load', async () => {
    let failing = true;
    server.use(
      signedIn,
      http.get(`${TEST_API_V1}/groups/g1/shared-wishes`, () =>
        failing
          ? apiErrorJson(500, 'internal_error')
          : apiJson<'FriendGroupSharedWishesResponse'>({ items: [wish(1, 'Aftersun')] })
      ),
      ...createGroupsHandlers([JEUDIS])
    );
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByText('Impossible de charger les envies communes.')
    ).toBeInTheDocument();
    failing = false;
    await user.click(screen.getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByRole('link', { name: 'Aftersun' })).toBeInTheDocument();
  });

  it('keeps a way back when the group does not load', async () => {
    server.use(
      signedIn,
      http.get(`${TEST_API_V1}/groups/g1`, () => apiErrorJson(500, 'internal_error')),
      ...createGroupsHandlers([JEUDIS])
    );

    renderPage();

    expect(await screen.findByText('Impossible de charger ce groupe.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mes groupes' })).toHaveAttribute('href', '/groupes');
  });

  it('says under a wish when it cannot be added', async () => {
    server.use(
      signedIn,
      http.post(`${TEST_API_V1}/groups/g1/watchlist/items`, () =>
        apiErrorJson(500, 'internal_error')
      ),
      ...createGroupsHandlers([
        { ...JEUDIS, sharedWishes: [wish(1, 'Aftersun'), wish(2, 'Past Lives')] },
      ])
    );
    const user = userEvent.setup();
    renderPage();

    const list = await screen.findByRole('list');
    const [aftersun, pastLives] = await within(list).findAllByRole('listitem');
    await user.click(
      within(aftersun!).getByRole('button', { name: 'Ajouter Aftersun à la liste du groupe' })
    );

    expect(await within(aftersun!).findByRole('alert')).toBeInTheDocument();
    expect(within(pastLives!).queryByRole('alert')).toBeNull();
  });

  it('says when the group cannot be found', async () => {
    server.use(signedIn, ...createGroupsHandlers([]));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Groupe introuvable' })).toBeInTheDocument();
  });
});
