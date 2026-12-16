import { describe, it, expect, afterEach, onTestFinished, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { mockWatchlistItem, authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import {
  buildShowcaseItem,
  buildWatchedMovie,
  requestedShowcaseSection,
} from '@/test-utils/titleItems';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { personalYearReview } from '@/test-utils/yearReview';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import HomePage from '@/app/pages/HomePage';
import { MOVIE_PAGE_CHUNK } from '@/app/moviePageChunk';
import { server } from '@/mocks/server';
import { resetSessionHintMemoryForTests } from '@/features/auth/session-hint';

function showcaseItems(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) =>
    buildShowcaseItem({
      id: 1000 + index,
      title: `${prefix} ${index + 1}`,
      year: '2024',
      voteAverage: 7.5,
      genreIds: [18],
    })
  );
}

const showcaseHandler = http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
  const section = requestedShowcaseSection(request);
  return apiJson<'MovieShowcaseListResponse'>({
    section,
    theme: new URL(request.url).searchParams.get('theme'),
    items: showcaseItems(section, 3),
    disclaimer: 'TMDB',
    tmdbAttributionUrl: 'https://www.themoviedb.org/',
  });
});

const collectionsHandler = http.get(`${TEST_API_V1}/movies/collections`, () =>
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
);

const authedUserHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
  apiJson<'UserProfileResponse'>(
    buildUserProfile({
      userId: 'u1',
      displayName: 'Alice',
      handle: 'alice',
      emailMasked: 'a***@test.local',
      uiTheme: 'system',
      accentColor: 'default',
    })
  )
);

const personalHandlers = [
  http.get(`${TEST_API_V1}/watchlist`, () =>
    apiJson<'WatchlistResponse'>({
      items: [
        mockWatchlistItem({
          tmdbId: 501,
          mediaType: 'movie',
          title: 'Film de ma liste',
          year: '2021',
          posterPath: null,
          voteAverage: 7.4,
          runtimeMinutes: 128,
          createdAt: '2026-01-01T00:00:00Z',
        }),
      ],
      total: 1,
      hasMore: false,
    })
  ),
  http.get(`${TEST_API_V1}/users/me/following-watched-movies`, () =>
    apiJson<'UserWatchedMoviesResponse'>({
      items: [
        buildWatchedMovie({
          tmdbId: 502,
          mediaType: 'movie',
          title: "Film d'un ami",
          year: '2019',
          posterPath: null,
          voteAverage: 6.2,
          runtimeMinutes: 95,
          genreIds: [18],
          watchedAt: '2026-02-01T00:00:00Z',
        }),
      ],
      total: null,
      hasMore: false,
    })
  ),
  http.get(`${TEST_API_V1}/users/me/watched-movies`, () =>
    apiJson<'UserWatchedMoviesResponse'>({
      items: [
        buildWatchedMovie({
          tmdbId: 27205,
          mediaType: 'movie',
          title: 'Inception',
          year: '2010',
          posterPath: null,
          genreIds: [28],
          watchedAt: '2026-03-01T00:00:00Z',
        }),
      ],
      total: null,
      hasMore: false,
    })
  ),
];

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderHomeAt(entry: { pathname: string; key: string }) {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

function renderPage(initialEntry = '/') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/" element={<HomePage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('HomePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('comes back on the genre and the platform picked before leaving', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    const user = userEvent.setup();
    const homeEntry = { pathname: '/', key: 'home-entry' };
    const first = renderHomeAt(homeEntry);
    const genres = await screen.findByRole('tablist', { name: /genre/i });
    await user.click(within(genres).getByRole('tab', { name: 'Comédie' }));
    const platforms = screen.getByRole('tablist', { name: /plateforme/i });
    await user.click(within(platforms).getByRole('tab', { name: 'Disney+' }));
    first.unmount();

    renderHomeAt(homeEntry);

    const genresAgain = await screen.findByRole('tablist', { name: /genre/i });
    expect(within(genresAgain).getByRole('tab', { name: 'Comédie' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(
      within(screen.getByRole('tablist', { name: /plateforme/i })).getByRole('tab', {
        name: 'Disney+',
      })
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('loads the film page code while the browser is idle', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      callback();
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const loadMoviePage = vi.spyOn(MOVIE_PAGE_CHUNK, 'load').mockResolvedValue({} as never);
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);

    renderPage();

    await screen.findByRole('tablist', { name: /genre/i });
    expect(loadMoviePage).toHaveBeenCalled();
  });

  const posterCard = async (title: string) =>
    (await screen.findByRole('heading', { name: title, level: 3 })).closest('li') as HTMLElement;

  function deferLowerRows() {
    const observers: Array<{
      callback: (entries: Partial<IntersectionObserverEntry>[]) => void;
      targets: Element[];
    }> = [];
    const idleCallbacks: Array<() => void> = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        targets: Element[] = [];
        constructor(public callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
          observers.push(this);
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
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => idleCallbacks.push(callback));
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const requested: string[] = [];
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        requested.push(section);
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: showcaseItems(section, 3),
          disclaimer: 'TMDB',
          tmdbAttributionUrl: 'https://www.themoviedb.org/',
        });
      }),
      http.get(`${TEST_API_V1}/movies/collections`, () => {
        requested.push('collections');
        return apiJson<'MovieCollectionListResponse'>({
          items: [],
          disclaimer: 'TMDB',
          tmdbAttributionUrl: '',
        });
      })
    );
    return { observers, idleCallbacks, requested };
  }

  async function expectOnlyTheFirstRows(requested: string[]) {
    renderPage();

    await screen.findByText('trending 1');
    expect(requested).not.toContain('provider');
    expect(requested).not.toContain('now-playing');
    expect(requested).not.toContain('collections');
  }

  const LOWER_ROWS = ['provider', 'now-playing', 'collections'];

  it('asks for the rows further down when they come close', async () => {
    const { observers, requested } = deferLowerRows();
    await expectOnlyTheFirstRows(requested);

    await act(async () => {
      for (const observer of observers) {
        observer.callback(observer.targets.map((target) => ({ target, isIntersecting: true })));
      }
    });
    await waitFor(() => expect(requested).toEqual(expect.arrayContaining(LOWER_ROWS)));
  });

  it('builds the rows further down once the page is idle, so a return lands where it left', async () => {
    const { idleCallbacks, requested } = deferLowerRows();
    await expectOnlyTheFirstRows(requested);

    await act(async () => {
      for (const callback of idleCallbacks.splice(0)) callback();
    });
    await waitFor(() => expect(requested).toEqual(expect.arrayContaining(LOWER_ROWS)));
  });

  it('ouvre sur un titre de niveau un et son introduction', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await screen.findByRole('heading', { name: 'Pour vous', level: 2 });
    expect(
      screen.getByRole('heading', { name: /on regarde ce soir/i, level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByText(/parcourez les sélections/i)).toBeInTheDocument();
  });

  it('presents the app to a visitor without a session, before any search', () => {
    localStorage.removeItem('mp.session-hint');
    resetSessionHintMemoryForTests();
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    expect(
      screen.getByRole('heading', { name: /sans y passer la soirée/i, level: 1 })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Voir la vidéo (2 min)' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/chercher un film/i)).not.toBeInTheDocument();
  });

  it('keeps the member top while a remembered session loads, then presents the app if it is gone', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    expect(
      screen.getByRole('heading', { name: /on regarde ce soir/i, level: 1 })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: /sans y passer la soirée/i, level: 1 })
    ).toBeInTheDocument();
  });

  it('aligns the rows on a single heading level under the h1', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    expect(
      await screen.findByRole('heading', { name: /tendances de la semaine/i, level: 2 })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /actuellement au cinéma/i, level: 2 })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /sagas et collections/i, level: 2 })
    ).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      await screen.findByRole('heading', { name: 'trending 1', level: 3 })
    ).toBeInTheDocument();
  });

  it('renders the unified card in the rails: the poster opens the film page', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: /voir les détails de «\u00a0trending 1\u00a0»/i })
    );

    expect(screen.getByTestId('location')).toHaveTextContent('/film/1000-trending-1');
  });

  it('most proposed: six ranked rows with the year and the genre, no night count, a link to the ten', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        const items = showcaseItems(section, section === 'most-proposed' ? 10 : 3).map(
          (item, index) =>
            section === 'most-proposed' ? { ...item, rank: index + 1, eventCount: 3 } : item
        );
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items,
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    const section = (
      await screen.findByRole('heading', { name: 'Les plus proposés', level: 2 })
    ).closest('section') as HTMLElement;
    const rows = await within(section).findAllByRole('listitem');
    expect(rows).toHaveLength(6);
    expect(within(section).getByRole('link', { name: /voir les 10 films/i })).toHaveAttribute(
      'href',
      '/films/les-plus-proposes'
    );
    const first = rows[0] as HTMLElement;
    expect(within(first).getByText('1')).toBeInTheDocument();
    expect(within(first).getByText('most-proposed 1')).toBeInTheDocument();
    expect(within(first).getByText('2024, Drame')).toBeInTheDocument();
    expect(within(section).queryByText(/soirée/i)).not.toBeInTheDocument();

    await userEvent.click(
      within(first).getByRole('button', {
        name: 'Voir les détails de «\u00a0most-proposed 1\u00a0»',
      })
    );
    expect(screen.getByTestId('location')).toHaveTextContent('/film/1000-most-proposed-1');
  });

  it('trending: a numbered top 10 at most, following the genre chips', async () => {
    const genres: (string | null)[] = [];
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        const section = requestedShowcaseSection(request);
        if (section === 'trending') genres.push(params.get('genreIds'));
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: showcaseItems(section, 12),
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    const section = (
      await screen.findByRole('heading', { name: /tendances de la semaine/i, level: 2 })
    ).closest('section') as HTMLElement;
    await within(section).findByText('Rang 10');
    expect(within(section).queryByText('Rang 11')).not.toBeInTheDocument();
    expect(within(section).getAllByRole('heading', { level: 3 })).toHaveLength(10);

    await userEvent.click(within(section).getByRole('tab', { name: 'Comédie' }));
    await waitFor(() => expect(genres).toContain('35'));
  });

  function watchlistAddRecorder() {
    const bodies: unknown[] = [];
    const handler = http.post(`${TEST_API_V1}/watchlist`, async ({ request }) => {
      bodies.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    });
    return { bodies, handler };
  }

  it('hover, signed-in: adding a showcase card to the watchlist sends its genres', async () => {
    stubHoverCapability();
    const added = watchlistAddRecorder();
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      ...personalHandlers,
      added.handler
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(
      within(await posterCard('trending 1')).getByRole('button', {
        name: 'Ajouter «\u00a0trending 1\u00a0» à ma liste',
      })
    );

    await waitFor(() =>
      expect(added.bodies).toEqual([
        expect.objectContaining({ tmdbId: 1000, title: 'trending 1', genreIds: [18] }),
      ])
    );
  });

  it('hover, signed-in: adding a friends row card to the watchlist sends its genres', async () => {
    stubHoverCapability();
    const added = watchlistAddRecorder();
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      ...personalHandlers,
      added.handler
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('tab', { name: 'Vos amis ont vu' }));
    await user.click(
      within(await posterCard("Film d'un ami")).getByRole('button', {
        name: "Ajouter «\u00a0Film d'un ami\u00a0» à ma liste",
      })
    );

    await waitFor(() =>
      expect(added.bodies).toEqual([
        expect.objectContaining({ tmdbId: 502, title: "Film d'un ami", genreIds: [18] }),
      ])
    );
  });

  it('hover, signed-in: the showcase card offers the watchlist toggle and Proposer', async () => {
    stubHoverCapability();
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      ...personalHandlers,
      http.get(`${TEST_API_V1}/events/mine`, () =>
        apiJson<'MyEventsListResponse'>({
          events: [],
          hasMore: false,
          totalActive: 0,
          totalFinished: 0,
        })
      )
    );
    renderPage();
    const user = userEvent.setup();

    const card = await posterCard('trending 1');
    expect(
      within(card).getByRole('button', { name: 'Ajouter «\u00a0trending 1\u00a0» à ma liste' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /plus d’actions/i })).not.toBeInTheDocument();

    await user.click(
      within(card).getByRole('button', {
        name: 'Proposer «\u00a0trending 1\u00a0» dans une soirée',
      })
    );

    expect(
      await screen.findByText(/proposer «\s*trending 1\s*» dans une soirée/i)
    ).toBeInTheDocument();
  });

  it('hover, signed-in: the watchlist rail card offers to remove the movie from the list', async () => {
    stubHoverCapability();
    let removedPath: string | null = null;
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      ...personalHandlers,
      http.delete(`${TEST_API_V1}/watchlist/:tmdbId`, ({ request }) => {
        removedPath = new URL(request.url).pathname;
        return new HttpResponse(null, { status: 204 });
      })
    );
    renderPage();
    const user = userEvent.setup();

    const card = await posterCard('Film de ma liste');
    expect(
      within(card).queryByRole('img', { name: 'Déjà dans votre liste' })
    ).not.toBeInTheDocument();

    await user.click(
      within(card).getByRole('button', {
        name: 'Retirer «\u00a0Film de ma liste\u00a0» de ma liste',
      })
    );

    await waitFor(() => expect(removedPath).toContain('/watchlist/501'));
  });

  it('signed-in: Pour vous switches between the list, the recommendations and the friends', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    const section = (await screen.findByRole('heading', { name: 'Pour vous', level: 2 })).closest(
      'section'
    ) as HTMLElement;
    const tabs = within(section).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      'À voir',
      'Recommandés',
      'Vos amis ont vu',
    ]);
    expect(
      within(section).queryByText('Parce que vous avez aimé Inception')
    ).not.toBeInTheDocument();
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    const mineCard = within(section).getByText('Film de ma liste').closest('li');
    expect(mineCard).toHaveTextContent('2021');
    expect(within(section).getByRole('link', { name: /^tout voir/i })).toHaveAttribute(
      'href',
      '/watchlist'
    );

    await userEvent.click(tabs[2] as HTMLElement);
    expect(await within(section).findByText("Film d'un ami")).toBeInTheDocument();
    expect(within(section).queryByText('Film de ma liste')).not.toBeInTheDocument();

    await userEvent.click(tabs[1] as HTMLElement);
    expect(await within(section).findByText('recommendations 1')).toBeInTheDocument();
    expect(within(section).getByText('Parce que vous avez aimé Inception')).toBeInTheDocument();
  });

  it('signed-in in December: leaves my year review to the account menu', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const reviewRequests: string[] = [];
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      ...personalHandlers,
      http.get(`${TEST_API_V1}/users/me/year-reviews/:year`, ({ request }) => {
        reviewRequests.push(request.url);
        return apiJson<'PersonalYearReviewResponse'>(personalYearReview({ year: 2026 }));
      })
    );
    renderPage();

    await screen.findByRole('heading', { name: 'Pour vous', level: 2 });

    expect(screen.queryByText('Mon bilan 2026')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /voir mon bilan/i })).not.toBeInTheDocument();
    expect(reviewRequests).toEqual([]);
  });

  it('signed-in with only a watchlist: Pour vous keeps that single tab', async () => {
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      ...personalHandlers.slice(0, 1),
      http.get(`${TEST_API_V1}/users/me/following-watched-movies`, () =>
        apiJson<'UserWatchedMoviesResponse'>({ items: [], total: null, hasMore: false })
      ),
      http.get(`${TEST_API_V1}/users/me/watched-movies`, () =>
        apiJson<'UserWatchedMoviesResponse'>({ items: [], total: null, hasMore: false })
      )
    );
    renderPage();

    const section = (await screen.findByRole('heading', { name: 'Pour vous', level: 2 })).closest(
      'section'
    ) as HTMLElement;
    expect(
      within(section)
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toEqual(['À voir']);
  });

  it('hover, visitor: the poster offers no library action', async () => {
    stubHoverCapability();
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    const card = await posterCard('trending 1');
    expect(within(card).getAllByRole('button')).toEqual([
      within(card).getByRole('button', { name: 'Voir les détails de «\u00a0trending 1\u00a0»' }),
    ]);
  });

  it('without hover capability: no kebab on the rails', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await screen.findByRole('heading', { name: 'Pour vous', level: 2 });
    await screen.findByRole('heading', { name: 'trending 1', level: 3 });
    expect(screen.queryByRole('button', { name: /plus d’actions/i })).not.toBeInTheDocument();
  });

  it('hides an empty row instead of leaving an orphan heading', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: section === 'most-proposed' ? [] : showcaseItems(section, 3),
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    await screen.findByRole('heading', { name: /tendances de la semaine/i, level: 2 });
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: /les plus proposés/i })).not.toBeInTheDocument();
    });
    const cinema = screen
      .getByRole('heading', { name: /actuellement au cinéma/i, level: 2 })
      .closest('section') as HTMLElement;
    expect(within(cinema).getByTestId('movie-preview-rail')).toBeInTheDocument();
  });

  it('shows now playing as a poster grid beside the most proposed list', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        const items = showcaseItems(section, 8).map((item, index) =>
          section === 'most-proposed' ? { ...item, rank: index + 1, eventCount: 3 } : item
        );
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items,
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    await screen.findByRole('heading', { name: 'Les plus proposés', level: 2 });
    const cinema = screen
      .getByRole('heading', { name: /actuellement au cinéma/i, level: 2 })
      .closest('section') as HTMLElement;
    await within(cinema).findByRole('heading', { name: 'now-playing 1', level: 3 });
    expect(within(cinema).queryByTestId('movie-preview-rail')).not.toBeInTheDocument();
    expect(within(cinema).getAllByRole('heading', { level: 3 })).toHaveLength(8);
  });

  it('keeps the most proposed slot while it loads, with now playing already in its grid', async () => {
    let releaseMostProposed: () => void = () => undefined;
    const mostProposedGate = new Promise<void>((resolve) => {
      releaseMostProposed = resolve;
    });
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, async ({ request }) => {
        const section = requestedShowcaseSection(request);
        if (section === 'most-proposed') await mostProposedGate;
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: showcaseItems(section, 8),
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    const cinema = (
      await screen.findByRole('heading', { name: /actuellement au cinéma/i, level: 2 })
    ).closest('section') as HTMLElement;
    await within(cinema).findByRole('heading', { name: 'now-playing 1', level: 3 });
    expect(within(cinema).queryByTestId('movie-preview-rail')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Les plus proposés', level: 2 })
    ).toBeInTheDocument();
    releaseMostProposed();
  });

  it('reports a failed most proposed ranking with a retry instead of dropping the row', async () => {
    let mostProposedFails = true;
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        if (section === 'most-proposed' && mostProposedFails) {
          return apiErrorJson(500, 'internal_error');
        }
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: showcaseItems(section, 3),
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    const mostProposed = (
      await screen.findByRole('heading', { name: 'Les plus proposés', level: 2 })
    ).closest('section') as HTMLElement;
    expect(
      await within(mostProposed).findByText('Cette sélection est momentanément indisponible.')
    ).toBeInTheDocument();

    mostProposedFails = false;
    await userEvent.click(within(mostProposed).getByRole('button', { name: 'Réessayer' }));

    expect(await within(mostProposed).findByText('most-proposed 1')).toBeInTheDocument();
  });

  it('affiche les pastilles de genre en onglets', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    const tablist = await screen.findByRole('tablist', { name: /genre/i });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs[0]).toHaveAccessibleName(/tous/i);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
  });

  it('leads the search to the results page', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await userEvent.type(screen.getByLabelText(/chercher un film/i), 'dune{enter}');

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/films/recherche?q=dune');
    });
  });

  it('starts a search from a suggested example', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await userEvent.click(screen.getByRole('button', { name: 'Dune' }));

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/films/recherche?q=Dune');
    });
  });

  it('exposes the streaming row with its platforms', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    expect(
      await screen.findByRole('heading', { name: /ce soir en streaming/i, level: 2 })
    ).toBeInTheDocument();
    const tablist = screen.getByRole('tablist', { name: /plateforme/i });
    expect(within(tablist).getByRole('tab', { name: 'Netflix' })).toBeInTheDocument();
    expect(within(tablist).getByRole('tab', { name: 'Disney+' })).toBeInTheDocument();
  });

  it('shows each streaming platform by its logo, still named for screen readers', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    const tablist = await screen.findByRole('tablist', { name: /plateforme/i });
    const tabs = within(tablist).getAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'Netflix',
      'Prime Video',
      'Disney+',
      'Canal+',
      'Apple TV',
    ]);
    for (const tab of tabs) {
      expect(tab).toHaveTextContent('');
      expect(tab.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('shows no personal row to a visitor', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    await screen.findByRole('heading', { name: /tendances de la semaine/i, level: 2 });
    expect(screen.queryByRole('heading', { name: 'Pour vous' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /dans votre liste/i })).not.toBeInTheDocument();
  });

  it('orders the sections: Pour vous, trending, streaming, cinema beside the most proposed', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await screen.findByRole('heading', { name: 'Pour vous', level: 2 });
    await screen.findByRole('heading', { name: 'Les plus proposés', level: 2 });
    const order = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent ?? '');
    const index = (name: string) => order.findIndex((text) => text.startsWith(name));
    expect(index('Pour vous')).toBeLessThan(index('Tendances de la semaine'));
    expect(index('Tendances de la semaine')).toBeLessThan(index('Ce soir en streaming'));
    expect(index('Ce soir en streaming')).toBeLessThan(index('Actuellement au cinéma'));
    expect(index('Actuellement au cinéma')).toBeLessThan(index('Les plus proposés'));
  });

  it('eager-loads the first posters of the first rendered rail only', async () => {
    const posterShowcaseHandler = http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
      const section = requestedShowcaseSection(request);
      return apiJson<'MovieShowcaseListResponse'>({
        section,
        theme: null,
        items: showcaseItems(section, 4).map((item) =>
          buildShowcaseItem({ ...item, posterPath: '/p.jpg' })
        ),
        disclaimer: 'TMDB',
        tmdbAttributionUrl: 'https://www.themoviedb.org/',
      });
    });
    let releaseWatchlist: () => void = () => undefined;
    const watchlistGate = new Promise<void>((resolve) => {
      releaseWatchlist = resolve;
    });
    const posterWatchlistHandler = http.get(`${TEST_API_V1}/watchlist`, async () => {
      await watchlistGate;
      return apiJson<'WatchlistResponse'>({
        items: [
          mockWatchlistItem({
            tmdbId: 501,
            mediaType: 'movie',
            title: 'Film de ma liste',
            year: '2021',
            posterPath: '/w.jpg',
            createdAt: '2026-01-01T00:00:00Z',
          }),
        ],
        total: 1,
        hasMore: false,
      });
    });
    const railImages = (heading: RegExp) => {
      const section = screen.getByRole('heading', { name: heading, level: 2 }).closest('section');
      return Array.from(section?.querySelectorAll('img') ?? []);
    };
    const railLoading = (heading: RegExp) =>
      railImages(heading).map((img) => img.getAttribute('loading'));

    server.use(
      authedUserHandler,
      posterWatchlistHandler,
      posterShowcaseHandler,
      collectionsHandler,
      ...personalHandlers
    );
    const { unmount } = renderPage();

    await waitFor(() => expect(railImages(/tendances de la semaine/i)).toHaveLength(4));
    expect(screen.queryByRole('heading', { name: 'Pour vous' })).not.toBeInTheDocument();
    expect(railLoading(/tendances de la semaine/i)).toEqual(['lazy', 'lazy', 'lazy', 'lazy']);

    releaseWatchlist();
    await screen.findByRole('heading', { name: 'Pour vous', level: 2 });
    expect(railLoading(/pour vous/i)).toEqual(['eager']);
    expect(railLoading(/tendances de la semaine/i)).toEqual(['lazy', 'lazy', 'lazy', 'lazy']);
    unmount();

    server.use(authMeGuestHandler, posterShowcaseHandler, collectionsHandler);
    renderPage();

    await waitFor(() => expect(railImages(/tendances de la semaine/i)).toHaveLength(4));
    expect(railLoading(/tendances de la semaine/i)).toEqual(['eager', 'eager', 'eager', 'lazy']);
  });

  it('leads to movie night creation from the top, without the old bottom band', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    const create = await screen.findByRole('link', { name: 'Créer une soirée' });
    const firstRow = await screen.findByRole('heading', { name: /tendances de la semaine/i });
    expect(create).toHaveAttribute('href', '/new');
    expect(create.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(screen.queryByText('Vous tenez votre film ?')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /créer une soirée/i })).toHaveLength(1);
  });

  it('declares a canonical on the root', () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://www.movie-picker.fr/'
    );
  });

  it('signale une section en panne sans casser la page', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, () => apiErrorJson(503, 'showcase_unavailable')),
      collectionsHandler
    );
    renderPage();

    expect((await screen.findAllByText(/momentanément indisponible/i)).length).toBeGreaterThan(0);
    expect(
      screen.getByRole('heading', { name: /sans y passer la soirée/i, level: 1 })
    ).toBeInTheDocument();
  });

  it('keeps a valid tab panel even when the section fails', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, () => new HttpResponse(null, { status: 503 }))
    );
    renderPage();

    const tabs = await screen.findAllByRole('tab', { selected: true });
    expect(tabs.length).toBeGreaterThan(0);
    for (const tab of tabs) {
      const panelId = tab.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      expect(document.getElementById(panelId as string)).not.toBeNull();
    }
  });
});
