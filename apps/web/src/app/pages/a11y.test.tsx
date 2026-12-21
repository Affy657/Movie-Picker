import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { buildMovieDetails } from '@/test-utils/movieDetails';
import { http } from 'msw';
import { apiJson, type ApiSchemas } from '@/mocks/apiJson';
import {
  buildShowcaseItem,
  buildWatchedMovie,
  requestedShowcaseSection,
} from '@/test-utils/titleItems';
import { buildPublicProfile } from '@/test-utils/publicProfile';
import { buildUserProfile } from '@/test-utils/userProfile';
import { axe } from 'vitest-axe';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import {
  authMeGuestHandler,
  createUserStatsHandler,
  createWatchlistHandlers,
  TEST_API_BASE,
  TEST_API_V1,
} from '@/mocks/handlers';
import LandingPage from '@/app/pages/LandingPage';
import HomePage from '@/app/pages/HomePage';
import ShowcaseListPage from '@/app/pages/ShowcaseListPage';
import MovieCollectionsPage from '@/app/pages/MovieCollectionsPage';
import ShowcaseThemesPage from '@/app/pages/ShowcaseThemesPage';
import CreateEvent from '@/features/events/pages/CreateEvent';
import LoginPage from '@/features/auth/pages/LoginPage';
import RegisterPage from '@/features/auth/pages/RegisterPage';
import ForgotPasswordPage from '@/features/auth/pages/ForgotPasswordPage';
import AccountPage from '@/app/pages/account/AccountPage';
import MyEventsPage from '@/features/events/pages/MyEventsPage';
import NotFoundPage from '@/app/pages/NotFoundPage';
import DonatePage from '@/app/pages/DonatePage';
import AssistantsPage from '@/app/pages/AssistantsPage';
import TechPage from '@/app/pages/TechPage';
import ServiceStatusPage from '@/app/pages/ServiceStatusPage';
import ProfilePage from '@/features/profile/pages/ProfilePage';
import ProfileMoviesPage from '@/features/profile/pages/ProfileMoviesPage';
import WatchlistPage from '@/features/library/pages/WatchlistPage';
import NotificationsPage from '@/features/notifications/pages/NotificationsPage';
import ServerErrorPage from '@/shared/components/ServerErrorPage';
import Modal from '@/shared/components/Modal';
import Button from '@/shared/components/Button';
import type { UseQueryResult } from '@tanstack/react-query';
import EventDetailSession from '@/features/events/pages/event-detail/EventDetailSession';
import type { EventData } from '@/features/events/types';
import type { MovieData } from '@/shared/types/movie';
import { Bookmark, CalendarPlus } from 'lucide-react';
import SessionGate from '@/app/components/SessionGate';
import { ROUTES } from '@/app/routes';
import { clearSessionHint, resetSessionHintMemoryForTests } from '@/features/auth/session-hint';
import { server, setBaseHandlers } from '@/mocks/server';

vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });

const MEASURED_DAY = { measuredMinutes: 1440, downMinutes: 0 };
const SERVICE_HISTORY: ApiSchemas['ServiceStatusHistoryResponse'] = {
  days: Array.from({ length: 90 }, (_, index) => {
    const measured = index >= 88;
    const day = measured ? MEASURED_DAY : { measuredMinutes: 0, downMinutes: 0 };
    return {
      date: new Date(Date.UTC(2026, 8, 19 + index)).toISOString().slice(0, 10),
      site: day,
      api: index === 89 ? { measuredMinutes: 1440, downMinutes: 25 } : day,
      database: day,
      medianLatencyMs: measured ? 150 : null,
      versions: measured ? ['1.76.0'] : [],
    };
  }),
  incidents: [
    {
      component: 'api',
      startedAt: '2026-12-17T02:10:00Z',
      endedAt: '2026-12-17T02:35:00Z',
      durationMinutes: 25,
      version: '1.76.0',
    },
  ],
};

const SERVICE_OBJECTIVES: ApiSchemas['ServiceObjectivesResponse'] = {
  windowDays: 28,
  objectives: [
    {
      kind: 'availability',
      goal: 0.995,
      thresholdMs: null,
      measured: 0.9997,
      budgetRemaining: 0.94,
      budgetRemainingByDay: Array.from({ length: 28 }, (_, index) => (index < 20 ? null : 0.94)),
    },
    {
      kind: 'latency',
      goal: 0.95,
      thresholdMs: 500,
      measured: 0.941,
      budgetRemaining: 0,
      budgetRemainingByDay: Array.from({ length: 28 }, (_, index) => 1 - index / 27),
    },
  ],
};

const AUTH_USER = buildUserProfile({
  userId: 'u-a11y',
  displayName: 'TestUser',
  emailMasked: 't***@test.local',
  uiTheme: 'light',
  accentColor: 'default',
});

const HEAVIEST_PAGE_AXE_BUDGET = 60000;

describe('accessibility (axe)', () => {
  setBaseHandlers(
    authMeGuestHandler,
    http.get(`${TEST_API_V1}/auth/oauth/providers`, () =>
      apiJson<'OAuthProvidersResponse'>({ providers: [] })
    ),
    http.get(`${TEST_API_V1}/users/:handle/watched-movies`, () =>
      apiJson<'UserWatchedMoviesResponse'>({ items: [], total: null, hasMore: false })
    ),
    createUserStatsHandler('alice')
  );

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function renderPage(ui: React.ReactElement) {
    const queryClient = createTestQueryClient();
    const { container } = render(
      <AppTestProviders client={queryClient}>
        <MemoryRouter>{ui}</MemoryRouter>
      </AppTestProviders>
    );
    return { container, queryClient };
  }

  function collapseVectorsToTheirAccessibleName(container: HTMLElement) {
    const collapsed = [...container.querySelectorAll('svg')].map((vector) => {
      const accessibleName = vector.querySelector(':scope > title');
      const presentational = [...vector.childNodes].filter((node) => node !== accessibleName);
      for (const node of presentational) vector.removeChild(node);
      return { vector, presentational };
    });

    return () => {
      for (const { vector, presentational } of collapsed) {
        for (const node of presentational) vector.appendChild(node);
      }
    };
  }

  async function assertNoViolations(
    container: HTMLElement,
    queryClient: ReturnType<typeof createTestQueryClient>
  ) {
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    const results = await axe(container);
    expect(
      results.violations,
      results.violations.map((v) => v.description).join('\n')
    ).toHaveLength(0);
  }

  it("LandingPage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<LandingPage />);
    await assertNoViolations(container, queryClient);
  });

  const showcaseItems = [
    buildShowcaseItem({
      id: 2001,
      mediaType: 'movie',
      title: 'Film vitrine',
      year: '2024',
      posterPath: null,
      voteAverage: 7.4,
      genreIds: [18],
      rank: 1,
      eventCount: 4,
    }),
  ];

  function showcaseHandlers() {
    return [
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) =>
        apiJson<'MovieShowcaseListResponse'>({
          section: requestedShowcaseSection(request),
          theme: null,
          items: showcaseItems,
          disclaimer: 'TMDB',
          tmdbAttributionUrl: 'https://www.themoviedb.org/',
        })
      ),
      http.get(`${TEST_API_V1}/movies/collections`, () =>
        apiJson<'MovieCollectionListResponse'>({
          items: [
            {
              id: 10,
              name: 'Star Wars',
              overview: null,
              posterPath: null,
              movieCount: 9,
              previewPosterPaths: [],
              movieIds: [],
            },
          ],
          disclaimer: 'TMDB',
          tmdbAttributionUrl: 'https://www.themoviedb.org/',
        })
      ),
    ];
  }

  it("HomePage n'a pas de violations", async () => {
    server.use(
      ...showcaseHandlers(),
      http.get(`${TEST_API_V1}/movies/tmdb/:tmdbId/details`, () =>
        apiJson<'MovieDetailsResponse'>(
          buildMovieDetails({ tmdbId: 2001, title: 'Film vitrine', overview: 'Un film.' })
        )
      )
    );
    const { container, queryClient } = renderPage(<HomePage />);
    await assertNoViolations(container, queryClient);
  });

  it("ShowcaseListPage n'a pas de violations", async () => {
    server.use(...showcaseHandlers());
    const { container, queryClient } = renderPage(<ShowcaseListPage variant="most-proposed" />);
    await assertNoViolations(container, queryClient);
  });

  it("MovieCollectionsPage n'a pas de violations", async () => {
    server.use(...showcaseHandlers());
    const { container, queryClient } = renderPage(<MovieCollectionsPage />);
    await assertNoViolations(container, queryClient);
  });

  it("ShowcaseThemesPage n'a pas de violations", async () => {
    server.use(...showcaseHandlers());
    const { container, queryClient } = renderPage(<ShowcaseThemesPage />);
    await assertNoViolations(container, queryClient);
  });

  it("CreateEvent n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<CreateEvent />);
    await assertNoViolations(container, queryClient);
  });

  it("LoginPage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<LoginPage />);
    await assertNoViolations(container, queryClient);
  });

  it("RegisterPage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<RegisterPage />);
    await assertNoViolations(container, queryClient);
  });

  it("ForgotPasswordPage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<ForgotPasswordPage />);
    await assertNoViolations(container, queryClient);
  });

  it("AccountPage (visiteur) n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<AccountPage />);
    await assertNoViolations(container, queryClient);
  });

  it(
    "TechPage n'a pas de violations",
    async () => {
      const { container, queryClient } = renderPage(<TechPage />);
      const restoreVectors = collapseVectorsToTheirAccessibleName(container);
      await assertNoViolations(container, queryClient);
      restoreVectors();
    },
    HEAVIEST_PAGE_AXE_BUDGET
  );

  it("DonatePage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<DonatePage />);
    await assertNoViolations(container, queryClient);
  });

  it('AssistantsPage has no violations', async () => {
    const { container, queryClient } = renderPage(<AssistantsPage />);
    await assertNoViolations(container, queryClient);
  });

  it("ServiceStatusPage n'a pas de violations", async () => {
    server.use(
      http.get(`${TEST_API_BASE}/health/ready`, () =>
        apiJson<'HealthReadyResponse'>(
          {
            status: 'unavailable',
            service: 'movie-picker-api',
            release: 'a58726d3f1c2',
            dependencies: [{ name: 'mongodb', status: 'unavailable', durationMs: 2000 }],
          },
          { status: 503 }
        )
      ),
      http.get(`${TEST_API_V1}/status/history`, () =>
        apiJson<'ServiceStatusHistoryResponse'>(SERVICE_HISTORY)
      ),
      http.get(`${TEST_API_V1}/status/objectives`, () =>
        apiJson<'ServiceObjectivesResponse'>(SERVICE_OBJECTIVES)
      )
    );
    const { container, queryClient } = renderPage(<ServiceStatusPage />);
    await screen.findByText('Service perturbé');
    await screen.findByText('API indisponible');
    await assertNoViolations(container, queryClient);
  });

  it("NotFoundPage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(<NotFoundPage />);
    await assertNoViolations(container, queryClient);
  });

  it("ServerErrorPage n'a pas de violations", async () => {
    const { container, queryClient } = renderPage(
      <ServerErrorPage error={new Error('boom')} onRetry={() => {}} />
    );
    await assertNoViolations(container, queryClient);
  });

  it("MyEventsPage n'a pas de violations", async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(AUTH_USER)),
      http.get(`${TEST_API_V1}/events/mine`, () =>
        apiJson<'MyEventsListResponse'>({
          events: [],
          hasMore: false,
          totalActive: 0,
          totalFinished: 0,
        })
      )
    );
    const queryClient = createTestQueryClient();
    const { container } = render(
      <AppTestProviders client={queryClient}>
        <MemoryRouter initialEntries={['/my-events']}>
          <Routes>
            <Route path="/my-events" element={<MyEventsPage />} />
            <Route path="/login" element={<div />} />
            <Route path="/new" element={<div />} />
          </Routes>
        </MemoryRouter>
      </AppTestProviders>
    );
    await assertNoViolations(container, queryClient);
  });

  it("ProfilePage avec badge soutien n'a pas de violations", async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/users/alice`, () =>
        apiJson<'PublicProfileResponse'>(
          buildPublicProfile({
            handle: 'alice',
            displayName: 'Alice',
            avatarId: 'alpha',
            bio: 'Cinéphile',
            memberSince: '2024-03-15T00:00:00Z',
            followingCount: 2,
            followersCount: 5,
            isSupporter: true,
            isFollowedByMe: null,
          })
        )
      ),
      http.get(`${TEST_API_V1}/users/alice/stats`, () =>
        apiJson<'UserStatsResponse'>({
          eventsCreated: 0,
          eventsJoined: 0,
          moviesProposed: 0,
          votesCast: 0,
          winningProposals: 0,
          moviesSeen: 0,
          currentStreakWeeks: 0,
          bestStreakWeeks: 0,
          favoriteGenres: [],
          dailyActivity: [],
          proposalsAverageRating: null,
          publicListCount: 0,
        })
      )
    );
    const queryClient = createTestQueryClient();
    const { container } = render(
      <AppTestProviders client={queryClient}>
        <MemoryRouter initialEntries={['/u/alice']}>
          <Routes>
            <Route path="/u/:handle" element={<ProfilePage />} />
            <Route path="/" element={<div />} />
          </Routes>
        </MemoryRouter>
      </AppTestProviders>
    );
    await screen.findByRole('heading', { name: 'Alice' });
    await assertNoViolations(container, queryClient);
  });

  describe('favorites', () => {
    const HEAT: ApiSchemas['FavoriteTitleResponse'] = {
      tmdbId: 949,
      mediaType: 'movie',
      title: 'Heat',
      year: '1995',
      posterPath: null,
    };
    const TWIN_PEAKS: ApiSchemas['FavoriteTitleResponse'] = {
      tmdbId: 1920,
      mediaType: 'tv',
      title: 'Twin Peaks',
      year: '1990',
      posterPath: null,
    };
    const OWNER = buildUserProfile({
      ...AUTH_USER,
      handle: 'alice',
      isProfilePublic: true,
      isWatchlistPublic: true,
    });

    it('the profile of an owner with free places has no violations', async () => {
      server.use(
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>({ ...OWNER, favorites: [HEAT, TWIN_PEAKS] })
        ),
        http.get(`${TEST_API_V1}/users/alice`, () =>
          apiJson<'PublicProfileResponse'>(
            buildPublicProfile({
              handle: 'alice',
              displayName: 'Alice',
              avatarId: 'alpha',
              bio: null,
              memberSince: '2024-03-15T00:00:00Z',
              followingCount: 0,
              followersCount: 0,
              isSupporter: false,
              isFollowedByMe: null,
              isWatchlistPublic: true,
              watchlistCount: 0,
              favorites: [HEAT, TWIN_PEAKS],
            })
          )
        )
      );
      const queryClient = createTestQueryClient();
      const { container } = render(
        <AppTestProviders client={queryClient}>
          <MemoryRouter initialEntries={['/u/alice']}>
            <Routes>
              <Route path="/u/:handle" element={<ProfilePage />} />
            </Routes>
          </MemoryRouter>
        </AppTestProviders>
      );
      await screen.findByRole('link', { name: /^modifier mes favoris$/i });
      await assertNoViolations(container, queryClient);
    });

    it('the favorites settings with the search open have no violations', async () => {
      server.use(
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>({ ...OWNER, favorites: [HEAT, TWIN_PEAKS] })
        )
      );
      const queryClient = createTestQueryClient();
      const { container } = render(
        <AppTestProviders client={queryClient}>
          <MemoryRouter initialEntries={['/settings/profil']}>
            <Routes>
              <Route path="/settings/*" element={<AccountPage />} />
            </Routes>
          </MemoryRouter>
        </AppTestProviders>
      );
      await userEvent.click(await screen.findByRole('button', { name: 'Ajouter un favori' }));
      await screen.findByRole('searchbox', { name: 'Rechercher un favori' });
      await assertNoViolations(container, queryClient);
    });
  });

  it("ProfileMoviesPage n'a pas de violations", async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/users/alice`, () =>
        apiJson<'PublicProfileResponse'>(
          buildPublicProfile({
            handle: 'alice',
            displayName: 'Alice',
            avatarId: 'alpha',
            bio: 'Cinéphile',
            memberSince: '2024-03-15T00:00:00Z',
            followingCount: 2,
            followersCount: 5,
            isSupporter: false,
            isFollowedByMe: null,
          })
        )
      ),
      http.get(`${TEST_API_V1}/users/alice/stats`, () =>
        apiJson<'UserStatsResponse'>({
          eventsCreated: 1,
          eventsJoined: 1,
          moviesProposed: 2,
          votesCast: 1,
          winningProposals: 1,
          moviesSeen: 1,
          currentStreakWeeks: 0,
          bestStreakWeeks: 0,
          favoriteGenres: [],
          dailyActivity: [],
          proposalsAverageRating: null,
          publicListCount: 0,
        })
      ),
      http.get(`${TEST_API_V1}/users/alice/watched-movies`, () =>
        apiJson<'UserWatchedMoviesResponse'>({
          items: [
            buildWatchedMovie({
              tmdbId: 27205,
              title: 'Inception',
              year: '2010',
              posterPath: null,
              genreIds: [28],
              mediaType: 'movie',
              watchedAt: '2026-06-01T00:00:00Z',
            }),
          ],
          total: null,
          hasMore: false,
        })
      )
    );
    const queryClient = createTestQueryClient();
    const { container } = render(
      <AppTestProviders client={queryClient}>
        <MemoryRouter initialEntries={['/u/alice/films']}>
          <Routes>
            <Route path="/u/:handle/films" element={<ProfileMoviesPage />} />
            <Route path="/u/:handle" element={<div />} />
          </Routes>
        </MemoryRouter>
      </AppTestProviders>
    );
    await screen.findByText('Inception');
    await assertNoViolations(container, queryClient);
  });

  it("WatchlistPage n'a pas de violations", async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u1',
            displayName: 'Alice',
            emailMasked: 'a***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
            ratingScale: 'ten',
          })
        )
      ),
      ...createWatchlistHandlers([
        {
          tmdbId: 200,
          mediaType: 'movie',
          title: 'Ancien Mais Bien Noté',
          year: '2000',
          posterPath: null,
          voteAverage: 9.0,
          runtimeMinutes: 90,
          createdAt: '2026-01-01T00:00:00Z',
        },
      ])
    );
    const queryClient = createTestQueryClient();
    const { container } = render(
      <AppTestProviders client={queryClient}>
        <MemoryRouter initialEntries={['/watchlist']}>
          <WatchlistPage />
        </MemoryRouter>
      </AppTestProviders>
    );
    await screen.findByText('Ancien Mais Bien Noté');
    await assertNoViolations(container, queryClient);
  });

  it('WatchlistPage with the hover actions on the posters has no violations', async () => {
    stubHoverCapability();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u1',
            displayName: 'Alice',
            emailMasked: 'a***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
            ratingScale: 'ten',
          })
        )
      ),
      ...createWatchlistHandlers([
        {
          tmdbId: 200,
          mediaType: 'movie',
          title: 'Ancien Mais Bien Noté',
          year: '2000',
          posterPath: null,
          voteAverage: 9.0,
          runtimeMinutes: 90,
          createdAt: '2026-01-01T00:00:00Z',
        },
      ])
    );
    const queryClient = createTestQueryClient();
    const { container } = render(
      <AppTestProviders client={queryClient}>
        <MemoryRouter initialEntries={['/watchlist']}>
          <WatchlistPage />
        </MemoryRouter>
      </AppTestProviders>
    );
    await screen.findByRole('button', { name: /^proposer «\u00a0ancien mais bien noté\u00a0»/i });
    await assertNoViolations(container, queryClient);
  });

  it('NotificationsPage (empty inbox) has no violations', async () => {
    const { container, queryClient } = renderPage(<NotificationsPage />);
    await screen.findByRole('heading', { name: /^notifications$/i, level: 1 });
    await assertNoViolations(container, queryClient);
  });

  describe('signed-out states (session gate, C9)', () => {
    function renderGate(ui: React.ReactElement) {
      resetSessionHintMemoryForTests();
      clearSessionHint();
      return renderPage(ui);
    }

    it("le portail avec titre visible n'a pas de violations", async () => {
      const { container, queryClient } = renderGate(
        <SessionGate
          icon={<Bookmark aria-hidden size={28} />}
          headingKey="watchlist.title"
          titleKey="watchlist.signedOutTitle"
          messageKey="watchlist.signedOutMessage"
        >
          <p>jamais rendu</p>
        </SessionGate>
      );
      await screen.findByRole('heading', { name: /^à voir$/i, level: 1 });
      await assertNoViolations(container, queryClient);
    });

    it('the gate with hidden title and back link has no violations', async () => {
      const { container, queryClient } = renderGate(
        <SessionGate
          icon={<CalendarPlus size={26} aria-hidden />}
          headingKey="nav.createEvent"
          headingHidden
          titleKey="events.create.signedOutTitle"
          messageKey="events.create.signedOutMessage"
          back={{ to: ROUTES.myEvents, labelKey: 'nav.myEvents' }}
        >
          <p>jamais rendu</p>
        </SessionGate>
      );
      await screen.findByRole('link', { name: /^j’ai déjà un compte$/i });
      await assertNoViolations(container, queryClient);
    });
  });

  describe('EventDetailSession (movie night page)', () => {
    const EVENT: EventData = {
      id: 'evt-a11y',
      title: 'Soirée ciné accessible',
      date: '2035-08-01',
      time: '21:00',
      slug: 'soiree-a11y',
      isFinished: false,
      isHost: true,
      myParticipant: { id: 'p1', pseudo: 'Alice' },
      participantCount: 2,
      votersCount: 1,
      movieCount: 3,
      participants: [
        { id: 'p1', pseudo: 'Alice', isCreator: true },
        { id: 'p2', pseudo: 'Bob' },
      ],
    };

    const MOVIES: MovieData[] = [
      {
        id: 'm1',
        eventId: 'evt-a11y',
        participantId: 'p1',
        tmdbId: 27205,
        title: 'Inception',
        year: '2010',
        posterPath: null,
        proposerPseudo: 'Alice',
        score: 2,
        up: 2,
        down: 0,
        voteAverage: 8.3,
        runtimeMinutes: 148,
        genreIds: [28, 878],
        pitchNote: 'Un casse dans les rêves',
        watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
      },
      {
        id: 'm2',
        eventId: 'evt-a11y',
        participantId: 'p2',
        tmdbId: 603,
        title: 'The Matrix',
        year: '1999',
        posterPath: null,
        proposerPseudo: 'Bob',
        score: -1,
        up: 0,
        down: 1,
        myVote: -1,
      },
      {
        id: 'm3',
        eventId: 'evt-a11y',
        participantId: 'p2',
        tmdbId: 218,
        title: 'La Cité de la peur',
        year: '1994',
        posterPath: null,
        proposerPseudo: 'Bob',
        score: 0,
        up: 0,
        down: 0,
        excludedFromWheel: true,
      },
    ];

    function renderEventSession(viewMode: 'grid' | 'list', event: EventData = EVENT) {
      localStorage.setItem('movies-view', viewMode);
      const queryClient = createTestQueryClient();
      const { container } = render(
        <AppTestProviders client={queryClient}>
          <MemoryRouter>
            <EventDetailSession
              slug="soiree-a11y"
              event={event}
              moviesQuery={
                {
                  isPending: false,
                  isError: false,
                  isSuccess: true,
                  error: null,
                  data: MOVIES,
                  refetch: () => Promise.resolve() as never,
                } as unknown as UseQueryResult<MovieData[]>
              }
              movies={MOVIES}
              participant={{ participantId: 'p1', pseudo: 'Alice' }}
              setParticipant={() => undefined}
              actionError={null}
              setActionError={() => undefined}
              refreshAll={() => undefined}
            />
          </MemoryRouter>
        </AppTestProviders>
      );
      return { container, queryClient };
    }

    it("vue liste (ligne dense) n'a pas de violations", async () => {
      server.use(authMeGuestHandler, ...createWatchlistHandlers([]));
      const { container, queryClient } = renderEventSession('list');
      await screen.findByRole('heading', { name: 'Inception' });
      await assertNoViolations(container, queryClient);
    });

    it("vue grille n'a pas de violations", async () => {
      server.use(authMeGuestHandler, ...createWatchlistHandlers([]));
      const { container, queryClient } = renderEventSession('grid');
      await screen.findByRole('heading', { name: 'Inception' });
      await assertNoViolations(container, queryClient);
    });

    it('closed movie night with a winner has no violations', async () => {
      server.use(authMeGuestHandler, ...createWatchlistHandlers([]));
      const { container, queryClient } = renderEventSession('list', {
        ...EVENT,
        isFinished: true,
        lifecycle: 'finished',
        closedAt: '2035-08-01T23:30:00Z',
        winners: [
          {
            movieId: MOVIES[0]!.id,
            pickMethod: 'wheel',
            pickedAt: '2035-08-01T23:29:00Z',
          },
        ],
      });
      await assertNoViolations(container, queryClient);
    });

    it('closed movie night without a movie has no violations', async () => {
      server.use(authMeGuestHandler, ...createWatchlistHandlers([]));
      const { container, queryClient } = renderEventSession('list', {
        ...EVENT,
        isFinished: true,
        lifecycle: 'finished',
        closedAt: '2035-08-01T23:30:00Z',
        winners: [],
        movieCount: 0,
      });
      await assertNoViolations(container, queryClient);
    });
  });

  describe('Modal (primitive de dialogue)', () => {
    it("une modale ouverte n'a pas de violations", async () => {
      const { container, queryClient } = renderPage(
        <Modal open onClose={() => undefined} title="Inviter des amis">
          <p>Partage ce lien pour que tes amis rejoignent la soirée.</p>
          <Button onClick={() => undefined}>Copier le lien</Button>
        </Modal>
      );
      await screen.findByRole('dialog');
      await assertNoViolations(container, queryClient);
    });

    it('une modale sans titre visible garde un nom accessible', async () => {
      const { container, queryClient } = renderPage(
        <Modal open onClose={() => undefined} ariaLabel="Aperçu de l'affiche" surface="media">
          <img src="/poster.jpg" alt="Affiche du film Inception" />
        </Modal>
      );
      expect(await screen.findByRole('dialog', { name: "Aperçu de l'affiche" })).toBeTruthy();
      await assertNoViolations(container, queryClient);
    });
  });
});
