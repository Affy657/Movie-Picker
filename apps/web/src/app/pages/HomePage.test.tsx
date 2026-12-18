import { describe, it, expect, afterEach, beforeEach, onTestFinished, vi } from 'vitest';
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
import { buildMovieDetails } from '@/test-utils/movieDetails';

function showcaseItems(prefix: string, count: number) {
  return Array.from({ length: count }, (_, index) =>
    buildShowcaseItem({
      id: 1000 + index,
      title: `${prefix} ${index + 1}`,
      year: '2024',
      voteAverage: 7.5,
      genreIds: [18],
      posterPath: `/${prefix}-${index}.jpg`,
    })
  );
}

const showcaseHandler = http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
  const section = requestedShowcaseSection(request);
  return apiJson<'MovieShowcaseListResponse'>({
    section,
    theme: new URL(request.url).searchParams.get('theme'),
    items: showcaseItems(section, 8),
    disclaimer: 'TMDB',
    tmdbAttributionUrl: 'https://www.themoviedb.org/',
  });
});

const detailsHandler = http.get(`${TEST_API_V1}/movies/tmdb/:tmdbId/details`, ({ params }) =>
  apiJson<'MovieDetailsResponse'>(
    buildMovieDetails({ tmdbId: Number(params.tmdbId), title: `Film ${String(params.tmdbId)}` })
  )
);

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

function observeTheFeed() {
  const observers: Array<{
    callback: (entries: Partial<IntersectionObserverEntry>[]) => void;
    targets: Element[];
  }> = [];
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
  return async function scrollDown() {
    await act(async () => {
      for (const observer of [...observers]) {
        observer.callback(observer.targets.map((target) => ({ target, isIntersecting: true })));
      }
    });
  };
}

describe('HomePage', () => {
  beforeEach(() => {
    server.use(detailsHandler);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  const posterCard = async (title: string) =>
    (await screen.findAllByRole('heading', { name: title, level: 3 }))[0]!.closest(
      'li'
    ) as HTMLElement;

  const rowSection = async (name: string | RegExp) =>
    (await screen.findByRole('heading', { name, level: 2 })).closest('section') as HTMLElement;

  it('loads the film page code while the browser is idle', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      callback();
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const loadMoviePage = vi.spyOn(MOVIE_PAGE_CHUNK, 'load').mockResolvedValue({} as never);
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);

    renderPage();

    await screen.findByRole('heading', { name: 'Top 10 du moment', level: 2 });
    expect(loadMoviePage).toHaveBeenCalled();
  });

  it('opens on the big question for a member without a night ahead', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    expect(
      await screen.findByRole('heading', { name: /on regarde quoi ce soir/i, level: 1 })
    ).toBeInTheDocument();
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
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

  it('keeps the member top empty while a remembered session loads, then presents the app if it is gone', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: /sans y passer la soirée/i, level: 1 })
    ).toBeInTheDocument();
  });

  it('opens on the top 10, then mixes platforms, cinema and themes on one heading level', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    await screen.findByRole('heading', { name: 'Actuellement au cinéma', level: 2 });
    await screen.findByRole('heading', { name: 'Ce soir en streaming', level: 2 });
    const order = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent ?? '');
    expect(order[0]).toBe('Top 10 du moment');
    expect(order.indexOf('Ce soir en streaming')).toBeLessThan(
      order.indexOf('Actuellement au cinéma')
    );
    expect(order).not.toContain('Pour vous');
    expect(await screen.findAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('renders the unified card in the rails: the poster opens the film page', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    const top = await rowSection('Top 10 du moment');
    await userEvent.click(
      await within(top).findByRole('button', {
        name: /voir les détails de «\u00a0trending 1\u00a0»/i,
      })
    );

    expect(screen.getByTestId('location')).toHaveTextContent('/film/1000-trending-1');
  });

  it('top 10: a numbered top 10 at most', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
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

    const top = await rowSection('Top 10 du moment');
    await within(top).findByText('Rang 10');
    expect(within(top).queryByText('Rang 11')).not.toBeInTheDocument();
    expect(within(top).getAllByRole('heading', { level: 3 })).toHaveLength(10);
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

    await user.click(
      within(card).getByRole('button', {
        name: 'Proposer «\u00a0trending 1\u00a0» dans une soirée',
      })
    );

    expect(
      await screen.findByText(/proposer «\s*trending 1\s*» dans une soirée/i)
    ).toBeInTheDocument();
  });

  it('signed-in: recommends from the last film seen right after the top 10', async () => {
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await screen.findByRole('heading', { name: 'Parce que vous avez aimé Inception', level: 2 });
    const order = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent ?? '');
    const feed = order.slice(order.indexOf('Top 10 du moment'));
    expect(feed.slice(0, 2)).toEqual(['Top 10 du moment', 'Parce que vous avez aimé Inception']);
  });

  it('signed-in: lays out the rows once the personal ones are known, so nothing moves', async () => {
    let releaseWatchlist = () => {};
    const watchlistArrived = new Promise<void>((resolve) => {
      releaseWatchlist = resolve;
    });
    server.use(
      authedUserHandler,
      showcaseHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/watchlist`, async () => {
        await watchlistArrived;
        return apiJson<'WatchlistResponse'>({ items: [], total: 0, hasMore: false });
      }),
      ...personalHandlers
    );
    renderPage();

    await screen.findByRole('heading', { name: /on regarde quoi ce soir/i, level: 1 });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByRole('heading', { name: 'Top 10 du moment', level: 2 })).toBeNull();

    releaseWatchlist();
    expect(
      await screen.findByRole('heading', { name: 'Top 10 du moment', level: 2 })
    ).toBeInTheDocument();
  });

  it('hover, signed-in: the watchlist row offers to remove the movie from the list', async () => {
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

    const row = await rowSection('Votre liste à voir');
    expect(within(row).getByRole('link', { name: /^tout voir/i })).toHaveAttribute(
      'href',
      '/watchlist'
    );
    await user.click(
      within(row).getByRole('button', {
        name: 'Retirer «\u00a0Film de ma liste\u00a0» de ma liste',
      })
    );

    await waitFor(() => expect(removedPath).toContain('/watchlist/501'));
  });

  it('signed-in: shows what friends have seen in a row of its own, further down', async () => {
    const scrollDown = observeTheFeed();
    server.use(authedUserHandler, showcaseHandler, collectionsHandler, ...personalHandlers);
    renderPage();

    await screen.findByRole('heading', { name: 'Top 10 du moment', level: 2 });
    await scrollDown();
    await screen.findByRole('heading', { name: 'Votre liste à voir', level: 2 });
    expect(screen.queryByRole('heading', { name: 'Vus par vos amis' })).not.toBeInTheDocument();
    await scrollDown();
    await scrollDown();

    const row = await rowSection('Vus par vos amis');
    expect(within(row).getByText("Film d'un ami")).toBeInTheDocument();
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

    await screen.findByRole('heading', { name: 'Votre liste à voir', level: 2 });

    expect(screen.queryByText('Mon bilan 2026')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /voir mon bilan/i })).not.toBeInTheDocument();
    expect(reviewRequests).toEqual([]);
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

  it('shows no personal row to a visitor', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    await screen.findByRole('heading', { name: 'Actuellement au cinéma', level: 2 });
    expect(screen.queryByRole('heading', { name: 'Votre liste à voir' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Vus par vos amis' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /parce que vous avez aimé/i })
    ).not.toBeInTheDocument();
  });

  it('hides a row with too few films instead of leaving it half empty', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: showcaseItems(section, section === 'now-playing' ? 3 : 8),
          disclaimer: '',
          tmdbAttributionUrl: '',
        });
      })
    );
    renderPage();

    await screen.findByRole('heading', { name: 'Ce soir en streaming', level: 2 });
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Actuellement au cinéma' })
      ).not.toBeInTheDocument()
    );
  });

  it('eager-loads the first posters of the top 10 only', async () => {
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        return apiJson<'MovieShowcaseListResponse'>({
          section,
          theme: null,
          items: showcaseItems(section, 8).map((item) =>
            buildShowcaseItem({ ...item, posterPath: '/p.jpg' })
          ),
          disclaimer: 'TMDB',
          tmdbAttributionUrl: 'https://www.themoviedb.org/',
        });
      })
    );
    renderPage();

    const loading = (section: HTMLElement) =>
      Array.from(section.querySelectorAll('[data-testid="movie-preview-rail"] img')).map((img) =>
        img.getAttribute('loading')
      );
    const top = await rowSection('Top 10 du moment');
    await waitFor(() => expect(loading(top)).toHaveLength(8));
    expect(loading(top)).toEqual([
      'eager',
      'eager',
      'eager',
      'lazy',
      'lazy',
      'lazy',
      'lazy',
      'lazy',
    ]);
    const cinema = await rowSection('Actuellement au cinéma');
    await waitFor(() => expect(loading(cinema)).toHaveLength(8));
    expect(loading(cinema)).not.toContain('eager');
  });

  it('filters the home in place from the genre chip', async () => {
    const genres: (string | null)[] = [];
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        const section = requestedShowcaseSection(request);
        if (section === 'discover') genres.push(params.get('genreIds'));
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
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Genres' }));
    await user.click(screen.getByRole('menuitem', { name: 'Horreur' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/?genre=27');
    expect(await screen.findByRole('heading', { name: 'Horreur', level: 1 })).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /sans y passer la soirée/i })
    ).not.toBeInTheDocument();
    await waitFor(() => expect(genres).toContain('27'));
  });

  it('opens a filtered address on its filters, each one removable', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage('/?genre=27&plateforme=netflix');

    expect(
      await screen.findByRole('heading', { name: 'Horreur, Netflix', level: 1 })
    ).toBeInTheDocument();
    await screen.findByRole('heading', { name: 'Top 10 du moment', level: 2 });

    await userEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Netflix' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/?genre=27');
    expect(await screen.findByRole('heading', { name: 'Horreur', level: 1 })).toBeInTheDocument();
  });

  it('leads to movie night creation from the top, without the old bottom band', async () => {
    server.use(authMeGuestHandler, showcaseHandler, collectionsHandler);
    renderPage();

    const create = await screen.findByRole('link', { name: 'Créer une soirée' });
    const firstRow = await screen.findByRole('heading', { name: 'Top 10 du moment' });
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

  it('retries a failed row on demand', async () => {
    let cinemaFails = true;
    server.use(
      authMeGuestHandler,
      collectionsHandler,
      http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
        const section = requestedShowcaseSection(request);
        if (section === 'now-playing' && cinemaFails) return apiErrorJson(500, 'internal_error');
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

    const top = await rowSection('Actuellement au cinéma');
    await waitFor(() =>
      expect(
        within(top).getByText('Cette sélection est momentanément indisponible.')
      ).toBeInTheDocument()
    );

    cinemaFails = false;
    await userEvent.click(within(top).getByRole('button', { name: 'Réessayer' }));

    expect(
      await within(await rowSection('Actuellement au cinéma')).findByText('now-playing 1')
    ).toBeInTheDocument();
  });
});
