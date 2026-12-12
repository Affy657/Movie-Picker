import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { buildUserProfile } from '@/test-utils/userProfile';
import { apiJson } from '@/mocks/apiJson';
import {
  createGroupsHandlers,
  TEST_API_V1,
  type MockGroup,
  type MockListPerson,
} from '@/mocks/handlers';
import { CreateEventDialogContext } from '@/features/events/components/create-event/createEventDialogContext';
import GroupPage from './GroupPage';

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

const JEUDIS: MockGroup = {
  id: 'g1',
  name: 'Les jeudis ciné',
  role: 'member',
  owner: LEA,
  members: [{ ...LEA, role: 'owner' }, ALICE],
};

function film(tmdbId: number, title: string, addedBy: MockListPerson = LEA) {
  return { tmdbId, mediaType: 'movie' as const, title, year: '2023', posterPath: null, addedBy };
}

const NINE_FILMS = [
  film(1, 'Perfect Days', ALICE),
  film(2, 'Past Lives'),
  film(3, 'Aftersun'),
  film(4, 'Anatomie d’une chute'),
  film(5, 'Les Feuilles mortes'),
  film(6, 'Le Garçon et le Héron'),
  film(7, 'Godzilla Minus One'),
  film(8, 'Le Règne animal'),
  film(9, 'Simple comme Sylvain'),
];

function signedInAs(person: MockListPerson) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(
      buildUserProfile({ userId: person.userId, displayName: person.displayName })
    )
  );
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderPage() {
  render(
    <AppTestProviders>
      <CreateEventDialogContext.Provider value={{ open: vi.fn(), dismiss: vi.fn() }}>
        <MemoryRouter initialEntries={['/groupes/g1']}>
          <Routes>
            <Route path="/groupes/:groupId" element={<GroupPage />} />
            <Route path="/groupes/:groupId/a-voir-ensemble" element={<p>Page de la liste</p>} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </CreateEventDialogContext.Provider>
    </AppTestProviders>
  );
}

async function watchlistSection() {
  return screen.findByRole('region', { name: 'À voir ensemble' });
}

describe('the watch-together list of a group', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  it('shows the seven latest additions with who added each, and opens the whole list', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, watchlist: NINE_FILMS }]));
    const user = userEvent.setup();
    renderPage();

    const section = await watchlistSection();
    const titles = await within(section).findAllByRole('link', { name: /^(?!Tout voir)/ });
    expect(titles).toHaveLength(7);
    [
      'Perfect Days, ajouté par vous',
      'Past Lives, ajouté par Léa',
      'Aftersun, ajouté par Léa',
      'Anatomie d’une chute, ajouté par Léa',
      'Les Feuilles mortes, ajouté par Léa',
      'Le Garçon et le Héron, ajouté par Léa',
      'Godzilla Minus One, ajouté par Léa',
    ].forEach((name, index) => expect(titles[index]).toHaveAccessibleName(name));
    expect(within(section).getByRole('img', { name: 'Ajouté par vous' })).toBeInTheDocument();
    expect(within(section).getAllByRole('img', { name: 'Ajouté par Léa' })).toHaveLength(6);

    await user.click(within(section).getByRole('link', { name: 'Tout voir, 9 films' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/groupes/g1/a-voir-ensemble');
  });

  it('shows four titles on a phone and keeps the draw for the page of the list', async () => {
    stubMatchMedia(true);
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, watchlist: NINE_FILMS }]));
    renderPage();

    const section = await watchlistSection();
    expect(
      await within(section).findByRole('link', { name: 'Tout voir, 9 films' })
    ).toBeInTheDocument();
    expect(within(section).getAllByRole('listitem')).toHaveLength(5);
    expect(within(section).queryByRole('button', { name: /piocher/i })).toBeNull();
  });

  it('invites to fill an empty list, and takes the viewer to the list page to add a film', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    const section = await watchlistSection();
    expect(
      await within(section).findByText(
        'Notez ici les films que vous voulez voir ensemble. Tout le groupe peut la remplir.'
      )
    ).toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /piocher/i })).toBeNull();

    await user.click(within(section).getAllByRole('button', { name: 'Ajouter un film' })[0]!);

    expect(screen.getByTestId('location')).toHaveTextContent('/groupes/g1/a-voir-ensemble');
  });

  it('draws a film of the list at random', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, watchlist: [film(2, 'Past Lives')] }])
    );
    const user = userEvent.setup();
    renderPage();

    const section = await watchlistSection();
    await user.click(await within(section).findByRole('button', { name: 'Piocher' }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Past Lives')).toBeInTheDocument();
  });

  it('renames the tab of the films the group saw together', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    expect(await screen.findByRole('tab', { name: /films vus/i })).toBeInTheDocument();
  });
});
