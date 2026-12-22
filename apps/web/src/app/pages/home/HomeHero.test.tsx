import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { CreateEventDialogContext } from '@/features/events/components/create-event/createEventDialogContext';
import { http } from 'msw';
import type { ApiSchemas } from '@/shared/api/contract';
import type { MyEventSummary } from '@/features/events/types';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildShowcaseItem } from '@/test-utils/titleItems';
import { buildUserProfile } from '@/test-utils/userProfile';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { buildMyEventSummary, buildMyEventWinner } from '@/test-utils/myEventSummary';
import { server } from '@/mocks/server';
import HomeHero from './HomeHero';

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

function isoDay(offsetDays: number): string {
  const day = new Date();
  day.setDate(day.getDate() + offsetDays);
  const month = String(day.getMonth() + 1).padStart(2, '0');
  return `${day.getFullYear()}-${month}-${String(day.getDate()).padStart(2, '0')}`;
}

const proposedFilms = Array.from({ length: 6 }, (_, index) => ({
  title: `Film ${index + 1}`,
  posterPath: `https://image.tmdb.org/t/p/w500/f${index}.jpg`,
}));

function night(overrides: Partial<MyEventSummary>): MyEventSummary {
  return buildMyEventSummary({
    id: overrides.slug ?? 'night',
    slug: 'night',
    title: 'Soirée',
    date: '2035-11-20',
    time: '21:00',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    isCreator: false,
    isParticipant: true,
    lifecycle: 'upcoming',
    participantCount: 4,
    movieCount: 6,
    hasVoted: false,
    topMovies: proposedFilms,
    participantsPreview: [
      { pseudo: 'Léa', avatarId: 'a1', avatarFrame: null },
      { pseudo: 'Bob', avatarId: 'a2', avatarFrame: null },
    ],
    ...overrides,
  });
}

function eventsHandler(active: MyEventSummary[], finished: MyEventSummary[] = []) {
  return http.get(`${TEST_API_V1}/events/mine`, ({ request }) => {
    const events =
      new URL(request.url).searchParams.get('scope') === 'finished' ? finished : active;
    return apiJson<'MyEventsListResponse'>({
      events,
      hasMore: false,
      totalActive: active.length,
      totalFinished: finished.length,
    });
  });
}

const odyssey = buildMyEventWinner({
  title: 'L’Odyssée',
  posterPath: 'https://image.tmdb.org/t/p/w500/odyssey.jpg',
  tmdbId: 1033462,
  year: '2026',
});

const odysseyDetails: ApiSchemas['MovieDetailsResponse'] = {
  tmdbId: 1033462,
  mediaType: 'movie',
  title: 'L’Odyssée',
  overview: null,
  tagline: null,
  director: null,
  cast: [],
  runtimeMinutes: 172,
  genres: [],
  releaseDate: null,
  trailerUrl: null,
  voteAverage: 7.6,
  posterPath: null,
  backdropPath: 'https://image.tmdb.org/t/p/w1280/odyssey-still.jpg',
  seasonCount: null,
  episodeCount: null,
  watchProviders: [],
  tmdbWatchPageUrl: null,
  originalTitle: null,
  originalLanguage: null,
  productionCountries: [],
  budget: null,
  voteCount: null,
  certification: null,
  collection: null,
  directorId: null,
  castMembers: [],
  crew: [],
  contentWarnings: [],
  ageRating: null,
  frenchReleaseDate: null,
  revenue: null,
  productionCompanies: [],
  networks: [],
  seriesStatus: null,
  nextEpisode: null,
  videos: [{ key: 'odyssey-trailer', name: 'Bande-annonce', type: 'Trailer', language: 'fr' }],
};

const odysseyDetailsHandler = http.get(`${TEST_API_V1}/movies/tmdb/1033462/details`, () =>
  apiJson<'MovieDetailsResponse'>(odysseyDetails)
);

const gauze = buildMyEventWinner({
  title: 'Gauze',
  posterPath: 'https://image.tmdb.org/t/p/w500/gauze.jpg',
  tmdbId: 1576988,
  year: '2025',
});

const gauzeDetailsHandler = http.get(`${TEST_API_V1}/movies/tmdb/1576988/details`, () =>
  apiJson<'MovieDetailsResponse'>({
    ...odysseyDetails,
    tmdbId: 1576988,
    title: 'Gauze',
    runtimeMinutes: 8,
    voteAverage: 9,
    videos: [{ key: 'gauze-trailer', name: 'Gauze', type: 'Trailer', language: 'en' }],
  })
);

const openCreateEvent = vi.fn();

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.search}
      {location.state ? JSON.stringify(location.state) : ''}
    </output>
  );
}

function renderHero() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <CreateEventDialogContext.Provider value={{ open: openCreateEvent, dismiss: vi.fn() }}>
          <Routes>
            <Route path="/" element={<HomeHero />} />
            <Route path="*" element={null} />
          </Routes>
          <LocationProbe />
        </CreateEventDialogContext.Provider>
      </MemoryRouter>
    </AppTestProviders>
  );
}

const onPhone = () => stubMatchMedia((query) => query.includes('max-width'));

describe('HomeHero', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    openCreateEvent.mockReset();
  });

  const pendingEventsHandler = http.get(
    `${TEST_API_V1}/events/mine`,
    () => new Promise<never>(() => {})
  );

  it('while the night loads, holds the height the top had at the last visit on this screen width', async () => {
    localStorage.setItem(
      'mp.home-hero-height',
      JSON.stringify({ width: window.innerWidth, height: 612 })
    );
    server.use(authedUserHandler, trendingHandler, pendingEventsHandler);
    renderHero();

    await waitFor(() =>
      expect(screen.getByTestId('home-hero').style.getPropertyValue('--home-hero-reserved')).toBe(
        '612px'
      )
    );
  });

  it('holds no remembered height from another screen width', async () => {
    localStorage.setItem(
      'mp.home-hero-height',
      JSON.stringify({ width: window.innerWidth + 200, height: 612 })
    );
    server.use(authedUserHandler, trendingHandler, pendingEventsHandler);
    renderHero();

    const hero = await screen.findByTestId('home-hero');
    expect(hero.style.getPropertyValue('--home-hero-reserved')).toBe('');
  });

  it('remembers the height of the top once the night is there, for the next visit', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: window.innerWidth, height: 612 })
    );
    server.use(authedUserHandler, trendingHandler, eventsHandler([night({ title: 'Vendredi' })]));
    renderHero();

    await screen.findByRole('heading', { level: 1, name: 'Vendredi' });
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem('mp.home-hero-height') ?? 'null')).toEqual({
        width: window.innerWidth,
        height: 612,
      })
    );
  });

  it('without a night ahead: the big question and one button that opens the creation window', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([]));
    renderHero();

    expect(
      await screen.findByRole('heading', { level: 1, name: /^On regarde quoi ce soir.\?$/ })
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Créer une soirée' }));
    expect(openCreateEvent).toHaveBeenCalledTimes(1);
  });

  it('keeps the question out of any sectioning element, like every page title', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([]));
    renderHero();

    const title = await screen.findByRole('heading', { level: 1 });
    expect(title.closest('article, aside, nav, section')).toBeNull();
  });

  it('when the nights fail to load: the big question, no error', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      http.get(`${TEST_API_V1}/events/mine`, () => apiErrorJson(500, 'internal_error'))
    );
    renderHero();

    expect(
      await screen.findByRole('heading', { level: 1, name: /^On regarde quoi ce soir.\?$/ })
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the next night only, with its state, its date and who comes', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([
        night({ slug: 'plus-tard', title: 'Plus tard', date: '2035-12-01' }),
        night({ slug: 'vendredi', title: 'Soirée du vendredi', date: isoDay(1) }),
      ])
    );
    renderHero();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Soirée du vendredi' })
    ).toBeInTheDocument();
    expect(screen.getByText('À venir')).toBeInTheDocument();
    expect(screen.getByText('Demain, 21h')).toBeInTheDocument();
    expect(screen.getByText('4 participants')).toBeInTheDocument();
    expect(screen.queryByText('Plus tard')).not.toBeInTheDocument();
  });

  it('a night still without films: Proposer un film opens its proposal window, Inviter its invitation window', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([night({ slug: 'vendredi', movieCount: 0, topMovies: [] })])
    );
    renderHero();

    await userEvent.click(await screen.findByRole('link', { name: 'Proposer un film' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/e/vendredi{"openPropose":true}');
  });

  it('opens the invitation window of the night from Inviter', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([night({ slug: 'vendredi' })]));
    renderHero();

    await userEvent.click(await screen.findByRole('link', { name: 'Inviter' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/e/vendredi{"openInvite":true}');
  });

  it('a night to vote on: Voter leads to the night', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([night({ slug: 'vendredi' })]));
    renderHero();

    expect(await screen.findByRole('link', { name: 'Voter' })).toHaveAttribute(
      'href',
      '/e/vendredi'
    );
  });

  it('once voted: Ouvrir la soirée instead of Voter', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([night({ slug: 'vendredi', hasVoted: true })])
    );
    renderHero();

    expect(await screen.findByRole('link', { name: 'Ouvrir la soirée' })).toHaveAttribute(
      'href',
      '/e/vendredi'
    );
    expect(screen.queryByRole('link', { name: 'Voter' })).not.toBeInTheDocument();
  });

  it('on a computer: the proposed films in a row of six posters', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([night({ slug: 'vendredi' })]));
    renderHero();

    const row = await screen.findByRole('list', { name: 'Films proposés' });
    expect(within(row).getAllByRole('img')).toHaveLength(6);
    expect(within(row).getByRole('img', { name: 'Film 6' })).toBeInTheDocument();
  });

  it('on a phone: three posters in a fan, no row, and Inviter as an icon', async () => {
    onPhone();
    server.use(authedUserHandler, trendingHandler, eventsHandler([night({ slug: 'vendredi' })]));
    const { container } = renderHero();

    await screen.findByRole('link', { name: 'Voter' });
    expect(screen.queryByRole('list', { name: 'Films proposés' })).not.toBeInTheDocument();
    expect(container.querySelectorAll('[aria-hidden] img[src*="/w185/"]')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Inviter' })).not.toHaveTextContent('Inviter');
  });

  it('a night that has started, for its host: Lancer la roue, and no invitation', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([
        night({ slug: 'ce-soir', lifecycle: 'live', isCreator: true, date: isoDay(0) }),
      ])
    );
    renderHero();

    expect(await screen.findByRole('link', { name: 'Lancer la roue' })).toHaveAttribute(
      'href',
      '/e/ce-soir'
    );
    expect(screen.getByText('En cours')).toBeInTheDocument();
    expect(screen.getByText('Ce soir, 21h')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Inviter' })).not.toBeInTheDocument();
  });

  it('a film chosen: the film of the night with its year, length and rating, and Ouvrir la soirée', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      eventsHandler([night({ slug: 'vendredi', winnerMovies: [odyssey] })])
    );
    renderHero();

    expect(await screen.findByText('Le film de la soirée')).toBeInTheDocument();
    expect(screen.getByText('L’Odyssée')).toBeInTheDocument();
    expect(await screen.findByText('2026, 2h52, 3,8/5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ouvrir la soirée' })).toHaveAttribute(
      'href',
      '/e/vendredi'
    );
    expect(screen.queryByRole('list', { name: 'Films proposés' })).not.toBeInTheDocument();
  });

  it('on a computer, plays the trailer of the chosen film from its large preview', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      eventsHandler([night({ slug: 'vendredi', winnerMovies: [odyssey] })])
    );
    renderHero();

    await userEvent.click(await screen.findByRole('button', { name: 'Bande-annonce' }));
    const dialog = await screen.findByRole('dialog', { name: 'L’Odyssée' });
    expect(within(dialog).getByTitle(/bande-annonce/i)).toHaveAttribute(
      'src',
      expect.stringContaining('/embed/odyssey-trailer')
    );
  });

  it('on a phone, plays the trailer from a button next to Ouvrir la soirée', async () => {
    onPhone();
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      eventsHandler([night({ slug: 'vendredi', winnerMovies: [odyssey] })])
    );
    renderHero();

    await userEvent.click(await screen.findByRole('button', { name: 'Bande-annonce' }));
    expect(await screen.findByRole('dialog', { name: 'L’Odyssée' })).toBeInTheDocument();
  });

  it('several films chosen: every film with its year, length and rating', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      gauzeDetailsHandler,
      eventsHandler([night({ slug: 'vendredi', winnerMovies: [odyssey, gauze] })])
    );
    renderHero();

    const films = await screen.findByRole('list', { name: 'Les films de la soirée' });
    const [first, second, ...others] = within(films).getAllByRole('listitem');
    expect(others).toHaveLength(0);
    expect(within(first!).getByRole('heading', { name: 'L’Odyssée' })).toBeInTheDocument();
    expect(within(second!).getByRole('heading', { name: 'Gauze' })).toBeInTheDocument();
    expect(await within(second!).findByText('2025, 8min, 4,5/5')).toBeInTheDocument();
    expect(screen.queryByText('Le film de la soirée')).not.toBeInTheDocument();
  });

  it('several films chosen, on a computer: each film plays its own trailer', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      gauzeDetailsHandler,
      eventsHandler([night({ slug: 'vendredi', winnerMovies: [odyssey, gauze] })])
    );
    renderHero();

    await userEvent.click(
      await screen.findByRole('button', { name: /^Bande-annonce de «\sGauze\s»$/ })
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTitle(/bande-annonce/i)).toHaveAttribute(
      'src',
      expect.stringContaining('gauze-trailer')
    );
  });

  it('several films chosen, on a phone: one trailer button per film, none next to Ouvrir la soirée', async () => {
    onPhone();
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      gauzeDetailsHandler,
      eventsHandler([night({ slug: 'vendredi', winnerMovies: [odyssey, gauze] })])
    );
    renderHero();

    expect(
      await screen.findByRole('button', { name: /^Bande-annonce de «\sL’Odyssée\s»$/ })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: /^Bande-annonce de «\sGauze\s»$/ })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bande-annonce' })).not.toBeInTheDocument();
  });

  it('a past night with several films still to rate: Noter les films', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      gauzeDetailsHandler,
      eventsHandler(
        [],
        [
          night({
            slug: 'mardi',
            date: isoDay(-2),
            lifecycle: 'finished',
            hasWinnerToRate: true,
            winnerMovies: [odyssey, gauze],
          }),
        ]
      )
    );
    renderHero();

    expect(await screen.findByRole('link', { name: 'Noter les films' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Les films de la soirée' })).toBeInTheDocument();
  });

  it('a night on hold, for its host: Lancer la roue, and Clôturer asks first', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([
        night({
          slug: 'hier',
          title: 'Hier soir',
          lifecycle: 'pending',
          isCreator: true,
          date: isoDay(-1),
        }),
      ])
    );
    renderHero();

    expect(await screen.findByRole('link', { name: 'Lancer la roue' })).toHaveAttribute(
      'href',
      '/e/hier'
    );
    expect(screen.getByText('En suspens')).toBeInTheDocument();
    expect(screen.getByText('Hier, 21h')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clôturer' }));
    expect(
      await screen.findByRole('dialog', { name: /^Clôturer sans choisir de film.\?$/ })
    ).toBeInTheDocument();
  });

  it('a night on hold that the user does not host stays off the top', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      eventsHandler([night({ slug: 'hier', lifecycle: 'pending', isCreator: false })])
    );
    renderHero();

    expect(
      await screen.findByRole('heading', { level: 1, name: /^On regarde quoi ce soir.\?$/ })
    ).toBeInTheDocument();
  });

  it('with nothing ahead, a night of the past week still to rate: Noter le film opens its rating window', async () => {
    server.use(
      authedUserHandler,
      trendingHandler,
      odysseyDetailsHandler,
      eventsHandler(
        [],
        [
          night({
            slug: 'samedi',
            lifecycle: 'finished',
            date: isoDay(-1),
            hasWinnerToRate: true,
            winnerMovies: [odyssey],
          }),
        ]
      )
    );
    renderHero();

    expect(await screen.findByRole('link', { name: 'Noter le film' })).toHaveAttribute(
      'href',
      '/e/samedi?rate'
    );
    expect(screen.getByText('Terminée')).toBeInTheDocument();
    expect(screen.getByText('Hier')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ouvrir la soirée' })).toHaveAttribute(
      'href',
      '/e/samedi'
    );
  });

  it('paints a decorative wall of small trending posters, hidden from screen readers', async () => {
    server.use(authedUserHandler, trendingHandler, eventsHandler([]));
    const { container } = renderHero();

    await waitFor(() =>
      expect(container.querySelectorAll('img[src*="/w154/"]').length).toBeGreaterThan(0)
    );
    for (const image of container.querySelectorAll('img[src*="/w154/"]')) {
      expect(image).toHaveAttribute('alt', '');
      expect(image.closest('[aria-hidden="true"]')).not.toBeNull();
    }
  });
});
