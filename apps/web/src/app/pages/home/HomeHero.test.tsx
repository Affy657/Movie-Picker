import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { CreateEventDialogContext } from '@/features/events/components/create-event/createEventDialogContext';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import type { MyEventSummary } from '@/features/events/types';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { authMeGuestHandler, TEST_API_V1 } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildShowcaseItem } from '@/test-utils/titleItems';
import { buildUserProfile } from '@/test-utils/userProfile';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import HomeHero from './HomeHero';
import { useHomeSearchHidden } from './homeSearchVisibility';
import { buildMyEventSummary } from '@/test-utils/myEventSummary';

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

const trendingHandler = http.get(`${TEST_API_V1}/movies/showcase`, () =>
  apiJson<'MovieShowcaseListResponse'>({
    section: 'trending',
    theme: null,
    items: Array.from({ length: 4 }, (_, index) =>
      buildShowcaseItem({
        id: 100 + index,
        title: `Tendance ${index + 1}`,
        year: '2024',
        posterPath: `https://image.tmdb.org/t/p/w500/p${index}.jpg`,
      })
    ),
    disclaimer: '',
    tmdbAttributionUrl: '',
  })
);

function night(overrides: Partial<MyEventSummary>): MyEventSummary {
  return buildMyEventSummary({
    id: overrides.slug ?? 'night',
    slug: 'night',
    title: 'Soirée',
    date: '2035-11-20',
    time: '20:30',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    isCreator: false,
    isParticipant: true,
    lifecycle: 'upcoming',
    participantCount: 4,
    movieCount: 3,
    hasVoted: true,
    ...overrides,
  });
}

function eventsHandler(events: MyEventSummary[]) {
  return http.get(`${TEST_API_V1}/events/mine`, () =>
    apiJson<'MyEventsListResponse'>({
      events,
      hasMore: false,
      totalActive: events.length,
      totalFinished: 0,
    })
  );
}

const openCreateEvent = vi.fn();

const searchHandler = http.get(`${TEST_API_V1}/search`, () =>
  apiJson<'GlobalSearchResponse'>({
    titles: [{ tmdbId: 438631, mediaType: 'movie', title: 'Dune', year: '2021', posterPath: null }],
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
);

const homeField = () =>
  screen.getByRole('searchbox', { name: 'Rechercher un film, une soirée, une liste ou un membre' });

function renderHero() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <CreateEventDialogContext.Provider value={{ open: openCreateEvent, dismiss: vi.fn() }}>
          <HomeHero />
        </CreateEventDialogContext.Provider>
      </MemoryRouter>
    </AppTestProviders>
  );
}

async function expectCreateNightBlock() {
  expect(await screen.findByText('Vous n’arrivez pas à choisir ?')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Comment ça marche' })).toHaveAttribute(
    'href',
    '/decouvrir'
  );
  expect(screen.queryByText('Votre prochaine soirée')).not.toBeInTheDocument();
}

async function expectVisitorCreateLink() {
  await expectCreateNightBlock();
  expect(screen.getByRole('link', { name: 'Créer une soirée' })).toHaveAttribute('href', '/new');
}

async function expectCreateWindowButton() {
  await expectCreateNightBlock();
  expect(screen.queryByRole('link', { name: 'Créer une soirée' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Créer une soirée' }));
  expect(openCreateEvent).toHaveBeenCalledTimes(1);
}

describe('HomeHero', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
    openCreateEvent.mockReset();
  });
  afterAll(() => server.close());

  it('keeps the title, the intro and the search on the left', () => {
    server.use(authMeGuestHandler, trendingHandler);
    renderHero();

    expect(screen.getByRole('heading', { name: /on regarde ce soir/i, level: 1 })).toBeVisible();
    expect(screen.getByText(/parcourez les sélections/i)).toBeInTheDocument();
    expect(screen.getByRole('search')).toBeInTheDocument();
  });

  it('keeps its h1 out of any sectioning element, so it keeps the size of the start shell title', () => {
    server.use(authMeGuestHandler, trendingHandler);
    renderHero();

    const title = screen.getByRole('heading', { name: /on regarde ce soir/i, level: 1 });
    expect(title.closest('article, aside, nav, section')).toBeNull();
  });

  it('visitor: offers to create a night with the wheel', async () => {
    server.use(authMeGuestHandler, trendingHandler);
    renderHero();

    await expectVisitorCreateLink();
    expect(screen.getByText(/chacun propose un film, tout le monde vote/i)).toBeInTheDocument();
  });

  it('signed in without a night ahead: the same create block', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([]));
    renderHero();

    await expectCreateWindowButton();
  });

  it('signed in with a pending night only: the create block', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([night({ slug: 'stuck', title: 'En suspens', lifecycle: 'pending' })])
    );
    renderHero();

    await expectCreateWindowButton();
    expect(screen.queryByText('En suspens')).not.toBeInTheDocument();
  });

  it('signed in when the nights fail to load: the create block, no error', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      http.get(`${TEST_API_V1}/events/mine`, () => apiErrorJson(500, 'internal_error'))
    );
    renderHero();

    await expectCreateWindowButton();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('signed in with nights ahead: the nearest one, its links and Créer une autre soirée', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([
        night({ slug: 'plus-tard', title: 'Plus tard', date: '2035-12-01' }),
        night({ slug: 'chez-lea', title: 'Soirée chez Léa', date: '2035-11-14', hasVoted: false }),
      ])
    );
    renderHero();

    const card = (await screen.findByText('Soirée chez Léa')).closest('a') as HTMLElement;
    expect(screen.getByText('Votre prochaine soirée')).toBeInTheDocument();
    expect(card).toHaveAttribute('href', '/e/chez-lea');
    expect(within(card).getByText('À vous de voter')).toBeInTheDocument();
    expect(screen.queryByText('Plus tard')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mes soirées' })).toHaveAttribute('href', '/my-events');
    expect(screen.getByRole('button', { name: 'Créer une autre soirée' })).toBeInTheDocument();
    expect(screen.queryByText('Vous n’arrivez pas à choisir ?')).not.toBeInTheDocument();
  });

  it('on a phone: the same card as Mes soirées, its label above, no Créer une autre soirée', async () => {
    stubMatchMedia((query) => query.includes('max-width'));
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([night({ slug: 'chez-lea', title: 'Soirée chez Léa' })])
    );
    renderHero();

    const card = (await screen.findByText('Soirée chez Léa')).closest('a') as HTMLElement;
    expect(within(card).queryByText('Votre prochaine soirée')).not.toBeInTheDocument();
    expect(screen.getByText('Votre prochaine soirée')).toBeInTheDocument();
    expect(within(card).getByText('4 participants, 3 films')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mes soirées' })).toHaveAttribute('href', '/my-events');
    expect(
      screen.queryByRole('button', { name: 'Créer une autre soirée' })
    ).not.toBeInTheDocument();
  });

  it('says En ce moment, not prochaine, above a night that has started', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([night({ slug: 'en-cours', title: 'Soirée en cours', lifecycle: 'live' })])
    );
    renderHero();

    await screen.findByText('Soirée en cours');
    expect(screen.getByText('En ce moment')).toBeInTheDocument();
    expect(screen.queryByText('Votre prochaine soirée')).not.toBeInTheDocument();
  });

  it('visitor on a phone: one link to create a night, with the short line', async () => {
    stubMatchMedia((query) => query.includes('max-width'));
    server.use(authMeGuestHandler, trendingHandler);
    renderHero();

    const link = await screen.findByRole('link', { name: /vous n’arrivez pas à choisir/i });
    expect(link).toHaveAttribute('href', '/new');
    expect(within(link).getByText('Créez une soirée, la roue tranche.')).toBeInTheDocument();
  });

  it('signed in on a phone: the compact card opens the creation window in place', async () => {
    stubMatchMedia((query) => query.includes('max-width'));
    server.use(authedUserHandler, trendingHandler, eventsHandler([]));
    renderHero();

    const card = await screen.findByRole('button', { name: /vous n’arrivez pas à choisir/i });
    expect(within(card).getByText('Créez une soirée, la roue tranche.')).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /vous n’arrivez pas à choisir/i })
    ).not.toBeInTheDocument();
    await userEvent.click(card);
    expect(openCreateEvent).toHaveBeenCalledTimes(1);
  });

  it('paints a decorative wall of small trending posters, hidden from screen readers', async () => {
    server.use(authMeGuestHandler, trendingHandler);
    const { container } = renderHero();

    await waitFor(() =>
      expect(container.querySelectorAll('img[src*="/w154/"]').length).toBeGreaterThan(0)
    );
    for (const image of container.querySelectorAll('img[src*="/w154/"]')) {
      expect(image).toHaveAttribute('alt', '');
      expect(image.closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });

  it('tells the header when its search scrolls above the screen, and back', () => {
    let notify: (entries: Partial<IntersectionObserverEntry>[]) => void = () => undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      }
    );
    let hidden = false;
    function Probe() {
      hidden = useHomeSearchHidden();
      return null;
    }
    server.use(authMeGuestHandler, trendingHandler);
    const { unmount } = render(
      <AppTestProviders>
        <MemoryRouter>
          <HomeHero />
          <Probe />
        </MemoryRouter>
      </AppTestProviders>
    );

    act(() => notify([{ isIntersecting: false, boundingClientRect: { top: -40 } as DOMRect }]));
    expect(hidden).toBe(true);
    act(() => notify([{ isIntersecting: true, boundingClientRect: { top: 120 } as DOMRect }]));
    expect(hidden).toBe(false);
    act(() => notify([{ isIntersecting: false, boundingClientRect: { top: 900 } as DOMRect }]));
    expect(hidden).toBe(false);
    act(() =>
      notify([
        { isIntersecting: false, boundingClientRect: { top: -40 } as DOMRect },
        { isIntersecting: true, boundingClientRect: { top: 80 } as DOMRect },
      ])
    );
    expect(hidden).toBe(false);

    act(() => notify([{ isIntersecting: false, boundingClientRect: { top: -40 } as DOMRect }]));
    unmount();
    let afterUnmount = true;
    function After() {
      afterUnmount = useHomeSearchHidden();
      return null;
    }
    render(<After />);
    expect(afterUnmount).toBe(false);
  });

  it('counts its search as hidden as soon as the sticky header covers it', () => {
    let notify: (entries: Partial<IntersectionObserverEntry>[]) => void = () => undefined;
    let observerOptions: IntersectionObserverInit | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(
          callback: (entries: Partial<IntersectionObserverEntry>[]) => void,
          options?: IntersectionObserverInit
        ) {
          notify = callback;
          observerOptions = options;
        }
        observe() {}
        disconnect() {}
      }
    );
    const computedStyle = globalThis.getComputedStyle.bind(globalThis);
    vi.stubGlobal('getComputedStyle', (element: Element, pseudo?: string | null) =>
      element instanceof HTMLFormElement
        ? ({ scrollMarginTop: '57px' } as CSSStyleDeclaration)
        : computedStyle(element, pseudo)
    );
    let hidden = false;
    function Probe() {
      hidden = useHomeSearchHidden();
      return null;
    }
    server.use(authMeGuestHandler, trendingHandler);
    render(
      <AppTestProviders>
        <MemoryRouter>
          <HomeHero />
          <Probe />
        </MemoryRouter>
      </AppTestProviders>
    );

    expect(observerOptions?.rootMargin).toBe('-57px 0px 0px 0px');
    act(() => notify([{ isIntersecting: false, boundingClientRect: { top: 8 } as DOMRect }]));
    expect(hidden).toBe(true);
    act(() => notify([{ isIntersecting: true, boundingClientRect: { top: 30 } as DOMRect }]));
    expect(hidden).toBe(false);
  });
  it('shows every kind of result under its field while typing', async () => {
    server.use(authMeGuestHandler, trendingHandler, searchHandler);
    renderHero();

    await userEvent.type(homeField(), 'dune');

    expect(await screen.findByRole('link', { name: /Nuit Dune/ })).toHaveAttribute(
      'href',
      '/e/dune-night'
    );
    expect(screen.getByRole('region', { name: 'Films et séries' })).toBeInTheDocument();
  });

  it('puts its results away with Escape and brings them back when typing again', async () => {
    server.use(authMeGuestHandler, trendingHandler, searchHandler);
    renderHero();
    await userEvent.type(homeField(), 'dune');
    await screen.findByRole('link', { name: /Nuit Dune/ });

    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('link', { name: /Nuit Dune/ })).not.toBeInTheDocument();

    await userEvent.type(homeField(), 's');
    expect(await screen.findByRole('link', { name: /Nuit Dune/ })).toBeInTheDocument();
  });

  it('gives the focus back to its field when Escape puts the results away from one of them', async () => {
    server.use(authMeGuestHandler, trendingHandler, searchHandler);
    renderHero();
    await userEvent.type(homeField(), 'dune');
    await screen.findByRole('link', { name: /Nuit Dune/ });

    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('link', { name: /Dune 2021/ })).toHaveFocus();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('link', { name: /Nuit Dune/ })).not.toBeInTheDocument();
    expect(homeField()).toHaveFocus();
  });

  it('puts its results away when the focus leaves the search', async () => {
    server.use(authMeGuestHandler, trendingHandler, searchHandler);
    renderHero();
    await userEvent.type(homeField(), 'dune');
    await screen.findByRole('link', { name: /Nuit Dune/ });

    act(() => screen.getByRole('button', { name: 'Dune' }).focus());

    expect(screen.queryByRole('link', { name: /Nuit Dune/ })).not.toBeInTheDocument();
  });

  it('closes its results once one is opened', async () => {
    server.use(authMeGuestHandler, trendingHandler, searchHandler);
    renderHero();
    await userEvent.type(homeField(), 'dune');

    await userEvent.click(await screen.findByRole('link', { name: /Nuit Dune/ }));

    expect(screen.queryByRole('region', { name: 'Films et séries' })).not.toBeInTheDocument();
  });
});
