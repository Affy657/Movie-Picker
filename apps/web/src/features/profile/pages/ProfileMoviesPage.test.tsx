import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildWatchedMovie } from '@/test-utils/titleItems';
import { buildPublicProfile } from '@/test-utils/publicProfile';
import { buildUserProfile } from '@/test-utils/userProfile';
import ProfileMoviesPage from '@/features/profile/pages/ProfileMoviesPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import { authMeGuestHandler, createSavedListsHandlers, TEST_API_V1 } from '@/mocks/handlers';

const ALICE_PROFILE = buildPublicProfile({
  handle: 'alice',
  displayName: 'Alice',
  avatarId: 'alpha',
  bio: null,
  memberSince: '2024-03-15T00:00:00Z',
  followingCount: 3,
  followersCount: 7,
  isSupporter: false,
  isFollowedByMe: null,
});

function movieItem(overrides: Record<string, unknown> = {}) {
  return buildWatchedMovie({
    tmdbId: 27205,
    title: 'Inception',
    year: '2010',
    posterPath: null,
    genreIds: [28],
    mediaType: 'movie',
    watchedAt: '2026-06-01T00:00:00Z',
    ...overrides,
  });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderPage(handle: string) {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[`/u/${handle}/films`]}>
        <Routes>
          <Route path="/u/:handle/films" element={<ProfileMoviesPage />} />
          <Route path="/u/:handle" element={<div data-testid="route-profile" />} />
          <Route path="/" element={<div data-testid="route-home" />} />
          <Route path="/settings" element={<div data-testid="route-settings" />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('ProfileMoviesPage (MSW)', () => {
  const server = setupServer(
    http.get(`${TEST_API_V1}/users/:handle`, () => apiJson<'PublicProfileResponse'>(ALICE_PROFILE)),
    http.get(`${TEST_API_V1}/users/:handle/watched-movies`, () =>
      apiJson<'UserWatchedMoviesResponse'>({
        items: [
          movieItem({ title: 'Inception', year: '2010' }),
          movieItem({ title: 'Interstellar', year: '2014' }),
          movieItem({ title: 'Arrival', year: '2016' }),
        ],
        total: null,
        hasMore: false,
      })
    )
  );

  beforeAll(() => server.listen({ onUnhandledFrame: 'warn' }));
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
  });
  afterAll(() => server.close());

  it('affiche le titre, le sous-titre et les films vus', async () => {
    renderPage('alice');

    expect(
      await screen.findByRole('heading', { name: /les films vus sur movie picker par alice/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/3 films vus/i)).toBeInTheDocument();
    expect(screen.getByText('Inception')).toBeInTheDocument();
    expect(screen.getByText('Interstellar')).toBeInTheDocument();
    expect(screen.getByText('Arrival')).toBeInTheDocument();
  });

  it('filtre les films par la recherche', async () => {
    const user = userEvent.setup();
    renderPage('alice');
    await screen.findByText('Inception');

    await user.type(
      screen.getByRole('searchbox', { name: /rechercher parmi les films/i }),
      'arriv'
    );

    expect(screen.getByText('Arrival')).toBeInTheDocument();
    expect(screen.queryByText('Inception')).not.toBeInTheDocument();
  });

  it('opens the film page when clicking a poster', async () => {
    const user = userEvent.setup();
    renderPage('alice');
    await screen.findByText('Inception');

    expect(screen.queryByRole('button', { name: /plus d.actions/i })).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: /voir les détails de «\u00a0inception\u00a0»/i })
    );

    expect(screen.getByTestId('location')).toHaveTextContent('/film/27205-inception');
  });

  it('hover, visitor: the poster offers no library action', async () => {
    stubHoverCapability();
    server.use(authMeGuestHandler);
    renderPage('alice');

    const card = (await screen.findByText('Inception')).closest('li') as HTMLElement;
    expect(within(card).getAllByRole('button')).toEqual([
      within(card).getByRole('button', { name: 'Voir les détails de «\u00a0Inception\u00a0»' }),
    ]);
  });

  it('shows not found for a private or unknown profile', async () => {
    server.use(http.get(`${TEST_API_V1}/users/:handle`, () => apiErrorJson(404, 'not_found')));
    renderPage('ghost');

    expect(await screen.findByText(/ce profil n.existe pas/i)).toBeInTheDocument();
  });

  it('tells a visitor the watched films are not public, with nothing to retry', async () => {
    server.use(
      http.get(`${TEST_API_V1}/users/:handle`, () =>
        apiJson<'PublicProfileResponse'>({ ...ALICE_PROFILE, isWatchedPublic: false })
      ),
      http.get(`${TEST_API_V1}/users/:handle/watched-movies`, () =>
        apiErrorJson(404, 'watched_not_found')
      )
    );
    renderPage('alice');

    expect(
      await screen.findByText('Les films vus de ce membre ne sont pas publics.')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /les films vus sur movie picker par alice/i })
    ).toBeInTheDocument();
    expect(screen.queryByText(/ce profil n.existe pas/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument();
    expect(screen.queryByText(/0 film vu/i)).not.toBeInTheDocument();
  });

  it('takes me to my settings instead of a 404 when my own profile is private', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u-me',
            displayName: 'Moi',
            emailMasked: 'm***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
            handle: 'moi',
            isProfilePublic: false,
          })
        )
      ),
      http.get(`${TEST_API_V1}/users/:handle`, () => apiErrorJson(404, 'not_found'))
    );
    renderPage('moi');

    expect(await screen.findByTestId('route-settings')).toBeInTheDocument();
  });

  it('reveals the rest of the movies when clicking "Load"', async () => {
    const items = Array.from({ length: 30 }, (_, i) =>
      movieItem({
        title: `Film ${i}`,
        watchedAt: `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
      })
    );
    server.use(
      http.get(`${TEST_API_V1}/users/:handle/watched-movies`, () =>
        apiJson<'UserWatchedMoviesResponse'>({ items, total: null, hasMore: false })
      )
    );
    const user = userEvent.setup();
    renderPage('alice');

    await screen.findByText('Film 29');
    expect(screen.queryByText('Film 0')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /charger les 6 films restants/i }));

    expect(await screen.findByText('Film 0')).toBeInTheDocument();
  });

  describe('a long watched history', () => {
    function watchedHistory(total: number) {
      const history = Array.from({ length: total }, (_, index) =>
        movieItem({
          tmdbId: 10_000 + index,
          title: `Titre ${String(index + 1).padStart(4, '0')}`,
          watchedAt: new Date(Date.UTC(2026, 0, 1) - index * 86_400_000).toISOString(),
        })
      );
      return http.get(`${TEST_API_V1}/users/:handle/watched-movies`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        const skip = Number(params.get('skip'));
        const page = history.slice(skip, skip + Number(params.get('take')));
        return apiJson<'UserWatchedMoviesResponse'>({
          items: page,
          total,
          hasMore: skip + page.length < total,
        });
      });
    }

    it('counts and lists every watched film, the oldest one included', async () => {
      server.use(watchedHistory(250));
      const user = userEvent.setup();
      renderPage('alice');

      expect(await screen.findByText('250 films vus')).toBeInTheDocument();
      await user.type(
        screen.getByRole('searchbox', { name: /rechercher parmi les films/i }),
        'Titre 0250'
      );
      expect(await screen.findByText('Titre 0250')).toBeInTheDocument();
    });

    it('counts every watched film even beyond what one page can list', async () => {
      server.use(watchedHistory(1_200));
      renderPage('alice');

      expect(await screen.findByText('1200 films vus')).toBeInTheDocument();
    });

    it('lists the film past the first thousand and finds it by the search', async () => {
      server.use(watchedHistory(1_001));
      const user = userEvent.setup();
      renderPage('alice');

      expect(await screen.findByText('1001 films vus')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: /charger les 977 films restants/i })
      ).toBeInTheDocument();
      await user.type(
        screen.getByRole('searchbox', { name: /rechercher parmi les films/i }),
        'Titre 1001'
      );
      expect(await screen.findByText('Titre 1001')).toBeInTheDocument();
    });
  });

  it('saves the watched films of another member in Mes listes', async () => {
    const bodies: unknown[] = [];
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'id-zoe',
            displayName: 'Zoé',
            emailMasked: 'z***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
            ratingScale: 'ten',
            handle: 'zoe',
          })
        )
      ),
      http.post(`${TEST_API_V1}/saved-lists`, async ({ request }) => {
        bodies.push(await request.clone().json());
      }),
      ...createSavedListsHandlers()
    );
    const user = userEvent.setup();
    renderPage('alice');

    await user.click(await screen.findByRole('button', { name: 'Enregistrer dans Mes listes' }));

    expect(await screen.findByRole('button', { name: 'Enregistrée' })).toBeInTheDocument();
    expect(bodies).toEqual([{ sourceType: 'memberWatched', sourceId: 'alice' }]);
  });
});
