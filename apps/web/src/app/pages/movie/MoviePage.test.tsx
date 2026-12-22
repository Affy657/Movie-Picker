import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type InitialEntry,
} from 'react-router';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson, type ApiSchemas } from '@/mocks/apiJson';
import { buildShowcaseItem, requestedShowcaseSection } from '@/test-utils/titleItems';
import { buildUserProfile } from '@/test-utils/userProfile';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import {
  authMeGuestHandler,
  createListsHandlers,
  createWatchedHandlers,
  TEST_API_V1,
  type MockWatchedMovie,
} from '@/mocks/handlers';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { removeVibrate, stubVibrate } from '@/test-utils/motion';
import MoviePage from '@/app/pages/movie/MoviePage';
import { forgetRecentPages, readRecentPages } from '@/shared/commands/recentPages';
import { HERO_POSTER_ATTRIBUTE } from '@/features/movies/utils/posterViewTransition';
import backLinkStyles from '@/shared/components/BackLink.module.css';
import { server } from '@/mocks/server';

vi.mock('@/features/events/components/MovieNightBar', () => ({
  default: ({ slug, onRemoved }: { slug: string; onRemoved: () => void }) => (
    <div>
      <p>Barre de la soirée {slug}</p>
      <button type="button" onClick={onRemoved}>
        Film retiré de la soirée
      </button>
    </div>
  ),
}));

const LONG_OVERVIEW =
  'Paul Atréides suit sa famille sur Arrakis, une planète de sable d’où vient l’épice.';

const dune: ApiSchemas['MovieDetailsResponse'] = {
  tmdbId: 438631,
  mediaType: 'movie',
  title: 'Dune',
  overview: LONG_OVERVIEW,
  tagline: null,
  director: 'Denis Villeneuve',
  cast: ['Timothée Chalamet'],
  runtimeMinutes: 155,
  genres: ['Science-Fiction', 'Aventure'],
  releaseDate: '2021-09-15',
  trailerUrl: null,
  voteAverage: 7.8,
  posterPath: null,
  backdropPath: null,
  seasonCount: null,
  episodeCount: null,
  watchProviders: [
    { providerId: 1899, name: 'Max', logoPath: null, type: 'flatrate' },
    { providerId: 2, name: 'Apple TV', logoPath: null, type: 'rent' },
  ],
  tmdbWatchPageUrl: 'https://www.themoviedb.org/movie/438631/watch?locale=FR',
  originalTitle: 'Dune',
  originalLanguage: 'en',
  productionCountries: ['US', 'CA'],
  budget: 165000000,
  voteCount: 12000,
  certification: 'U',
  collection: { id: 726871, name: 'La saga Dune' },
  directorId: 137427,
  castMembers: [
    { name: 'Timothée Chalamet', character: 'Paul Atréides', profilePath: null },
    { name: 'Zendaya', character: 'Chani', profilePath: null },
  ],
  crew: [
    { job: 'director', name: 'Denis Villeneuve' },
    { job: 'composer', name: 'Hans Zimmer' },
  ],
  contentWarnings: [],
  ageRating: null,
  frenchReleaseDate: '2021-09-15',
  revenue: 402027830,
  productionCompanies: ['Legendary Pictures'],
  networks: [],
  seriesStatus: null,
  nextEpisode: null,
  videos: [
    { key: 'n9xhJrPXop4', name: 'Bande-annonce officielle', type: 'Trailer', language: 'fr' },
  ],
};

const detailsHandler = http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
  apiJson<'MovieDetailsResponse'>(dune)
);

const streamingLinksHandler = http.get(`${TEST_API_V1}/movies/tmdb/438631/streaming-links`, () =>
  apiJson<'StreamingLinksResponse'>({
    links: [
      {
        providerId: 2,
        access: 'rent',
        url: 'https://tv.apple.com/fr/movie/dune/rent',
        price: 3.99,
        currency: 'EUR',
      },
      {
        providerId: 2,
        access: 'buy',
        url: 'https://tv.apple.com/fr/movie/dune/buy',
        price: 9.99,
        currency: 'EUR',
      },
      {
        providerId: 1899,
        access: 'flatrate',
        url: 'https://play.hbomax.com/movie/dune',
        price: null,
        currency: null,
      },
    ],
    bundles: [
      {
        hostProviderId: 381,
        hostName: 'Canal+',
        hostLogoPath: 'https://image.tmdb.org/t/p/w45/gliWKhLJVdm7QwL1braBCRko5dx.png',
        includedProviderId: 1899,
        includedName: 'HBO Max',
        url: 'https://www.canalplus.com/cinema/dune/h/1_50001',
      },
    ],
  })
);

const pendingDetailsHandler = http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, async () => {
  await new Promise(() => undefined);
  return apiJson<'MovieDetailsResponse'>(dune);
});

const duneSeedEntry: InitialEntry = {
  pathname: '/film/438631-dune',
  state: { fromApp: true, seed: { tmdbId: 438631, mediaType: 'movie', title: 'Dune' } },
};

const showcaseHandler = http.get(`${TEST_API_V1}/movies/showcase`, ({ request }) => {
  const section = requestedShowcaseSection(request);
  const items =
    section === 'collection'
      ? [
          buildShowcaseItem({ id: 438631, title: 'Dune', year: '2021' }),
          buildShowcaseItem({ id: 693134, title: 'Dune : Deuxième partie', year: '2024' }),
        ]
      : [buildShowcaseItem({ id: 329865, title: `Film ${section}`, year: '2016' })];
  return apiJson<'MovieShowcaseListResponse'>({
    section,
    theme: null,
    items,
    disclaimer: '',
    tmdbAttributionUrl: '',
  });
});

const signedInHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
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
);

const watchlistHandler = http.get(`${TEST_API_V1}/watchlist`, () =>
  apiJson<'WatchlistResponse'>({ items: [], total: 0, hasMore: false })
);

function nightsHandler(body: Partial<ApiSchemas['MovieNightsResponse']>) {
  return http.get(`${TEST_API_V1}/movies/tmdb/438631/nights`, () =>
    apiJson<'MovieNightsResponse'>({
      nights: [],
      proposalCount: 0,
      winCount: 0,
      rating: null,
      seenBy: [],
      seenCount: 0,
      ...body,
    })
  );
}

const DUNE_SEEN_ELSEWHERE: MockWatchedMovie = {
  tmdbId: 438631,
  title: 'Dune',
  year: '2021',
  source: 'elsewhere',
  myRating: 8,
};

function signedInWith(watched: MockWatchedMovie[] = []) {
  return [
    signedInHandler,
    watchlistHandler,
    detailsHandler,
    showcaseHandler,
    nightsHandler({}),
    ...createListsHandlers(),
    ...createWatchedHandlers(watched),
  ];
}

function inDocumentOrder(elements: HTMLElement[]): boolean {
  return elements.every(
    (element, index) =>
      index === 0 ||
      !!(elements[index - 1]!.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
  );
}

function LocationProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="location">{`${location.pathname}${location.search}`}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Page précédente du navigateur
      </button>
    </>
  );
}

function renderPage(entries: InitialEntry | InitialEntry[] = '/film/438631-dune') {
  const initialEntries = Array.isArray(entries) ? entries : [entries];
  return render(
    <AppTestProviders client={createTestQueryClient()}>
      <MemoryRouter initialEntries={initialEntries} initialIndex={initialEntries.length - 1}>
        <Routes>
          <Route path="/film/:movieRef" element={<MoviePage mediaType="movie" />} />
          <Route path="/serie/:movieRef" element={<MoviePage mediaType="tv" />} />
          <Route path="*" element={null} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('MoviePage', () => {
  it('shows the film with its facts, scores and where to watch it', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    expect(screen.queryByText(/titre original/i)).not.toBeInTheDocument();
    expect(within(title.closest('header')!).getByText('2021')).toBeInTheDocument();
    expect(screen.getAllByText('Tous publics')).toHaveLength(2);
    expect(screen.getByText('12 000 votes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /max/i })).toHaveAttribute(
      'href',
      'https://www.themoviedb.org/movie/438631/watch?locale=FR'
    );
    expect(screen.getByRole('button', { name: 'Location et achat' })).toBeInTheDocument();
  });

  it('opens each streaming logo on its platform and shows what Canal+ includes', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler, streamingLinksHandler);
    renderPage();

    expect(
      await screen.findByRole('link', { name: 'Ouvrir sur Max (nouvel onglet)' })
    ).toHaveAttribute('href', 'https://play.hbomax.com/movie/dune');
    expect(
      screen.getByRole('link', { name: 'Ouvrir Canal+ avec HBO Max (nouvel onglet)' })
    ).toHaveAttribute('href', 'https://www.canalplus.com/cinema/dune/h/1_50001');
    expect(screen.getByText('Canal+ avec HBO Max')).toBeInTheDocument();
  });

  it('lists rental and purchase offers with their price, TMDB last', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler, streamingLinksHandler);
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('link', { name: 'Ouvrir sur Max (nouvel onglet)' });
    await user.click(screen.getByRole('button', { name: 'Location et achat' }));

    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Apple TV3,99\u00a0€',
      'Apple TV9,99\u00a0€',
      'Toutes les offres sur TMDB',
    ]);
    expect(items.map((item) => item.getAttribute('aria-label'))).toEqual([
      'Apple TV, Location, 3,99\u00a0€ (nouvel onglet)',
      'Apple TV, Achat, 9,99\u00a0€ (nouvel onglet)',
      null,
    ]);
    expect(items[0]).toHaveAttribute('href', 'https://tv.apple.com/fr/movie/dune/rent');
    expect(items[1]).toHaveAttribute('href', 'https://tv.apple.com/fr/movie/dune/buy');
    expect(items[2]).toHaveAttribute('href', dune.tmdbWatchPageUrl);
  });

  it('falls back to the TMDB page when the platforms cannot be reached', async () => {
    server.use(
      authMeGuestHandler,
      detailsHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/streaming-links`, () =>
        apiJson<'StreamingLinksResponse'>({ links: [], bundles: [] })
      )
    );
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Dune' });
    expect(screen.getByRole('link', { name: /max/i })).toHaveAttribute(
      'href',
      dune.tmdbWatchPageUrl
    );
    await user.click(screen.getByRole('button', { name: 'Location et achat' }));
    expect(screen.getByRole('menuitem', { name: /apple tv/i })).toHaveAttribute(
      'href',
      dune.tmdbWatchPageUrl
    );
  });

  it('shows rental and purchase offers in a sheet on a phone', async () => {
    stubMatchMedia((query) => query.includes('max-width'));
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler, streamingLinksHandler);
    const user = userEvent.setup();
    renderPage();

    await screen.findByRole('link', { name: 'Ouvrir sur Max (nouvel onglet)' });
    await user.click(screen.getByRole('button', { name: 'Location et achat' }));

    const sheet = await screen.findByRole('dialog', { name: 'Location et achat' });
    expect(within(sheet).getAllByRole('menuitem')).toHaveLength(3);
    vi.unstubAllGlobals();
  });

  it('marks its poster as the landing place of the poster that flies from a card', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({ ...dune, posterPath: '/dune.jpg' })
      ),
      showcaseHandler
    );
    const { container } = renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const hero = await vi.waitFor(() => {
      const poster = container.querySelector(`[${HERO_POSTER_ATTRIBUTE}]`);
      expect(poster).not.toBeNull();
      return poster!;
    });
    expect(hero.getAttribute('src')).toContain('dune.jpg');
  });

  it('warns about an adult, violent film in its hero, the badge standing for the rating', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({
          ...dune,
          certification: '18',
          contentWarnings: ['violence', 'adult'],
        })
      ),
      showcaseHandler
    );
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const hero = title.closest('header')!;
    const warnings = await within(hero).findByRole('list', { name: 'Avertissements' });
    expect(
      within(warnings)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['18+', 'Violence']);
    expect(within(hero).queryByText('-18')).not.toBeInTheDocument();
    expect(screen.getByText('Interdit aux moins de 18 ans')).toBeInTheDocument();
  });

  it('shows the trigger warnings of the film in its hero, credited to their source', async () => {
    server.use(
      authMeGuestHandler,
      detailsHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/trigger-warnings`, () =>
        apiJson<'TriggerWarningsResponse'>({ warnings: ['flashingLights'] })
      )
    );
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const hero = title.closest('header')!;
    const warnings = await within(hero).findByRole('list', { name: 'Trigger warnings' });
    expect(warnings).toHaveTextContent('Lumières clignotantes');
    expect(
      within(hero).getByRole('link', { name: 'Source\u00a0: DoesTheDogDie.com' })
    ).toBeInTheDocument();
  });

  it('sets the warnings after the scores and the actions, where coming late they push neither', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({ ...dune, contentWarnings: ['violence'] })
      ),
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/trigger-warnings`, () =>
        apiJson<'TriggerWarningsResponse'>({ warnings: ['flashingLights'] })
      )
    );
    renderPage();

    const triggerWarnings = await screen.findByRole('list', { name: 'Trigger warnings' });
    const contentWarnings = screen.getByRole('list', { name: 'Avertissements' });
    const scores = screen.getByLabelText('Notes');
    const share = screen.getByRole('button', { name: 'Partager' });
    for (const warnings of [contentWarnings, triggerWarnings]) {
      expect(scores.compareDocumentPosition(warnings)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(share.compareDocumentPosition(warnings)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
  });

  it('keeps the room of the scores while the details load, the Letterboxd rating waiting for the TMDB one it sits after', async () => {
    server.use(
      authMeGuestHandler,
      pendingDetailsHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/letterboxd-rating`, () =>
        apiJson<'LetterboxdRatingResponse'>({
          rating: { average: 3.92, count: 1204512, url: 'https://letterboxd.com/film/dune-2021/' },
        })
      )
    );
    renderPage(duneSeedEntry);

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    await waitFor(() =>
      expect(title.closest('header')!.querySelector('[class*="scoresPending"]')).toBeInTheDocument()
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByLabelText('Notes')).toBeNull();
  });

  it('shows the Letterboxd rating next to the TMDB one, in the scale of the reader, with a link to the film there', async () => {
    server.use(
      authMeGuestHandler,
      detailsHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/letterboxd-rating`, () =>
        apiJson<'LetterboxdRatingResponse'>({
          rating: { average: 3.92, count: 1204512, url: 'https://letterboxd.com/film/dune-2021/' },
        })
      )
    );
    renderPage();

    const scores = await screen.findByLabelText('Notes');
    const link = await within(scores).findByRole('link', {
      name: 'Letterboxd\u00a0: ouvrir la page du film (nouvel onglet)',
    });
    expect(link).toHaveAttribute('href', 'https://letterboxd.com/film/dune-2021/');
    expect(link).toHaveAttribute('target', '_blank');
    const letterboxd = link.closest('div')!;
    expect(letterboxd).toHaveTextContent('3,9/5');
    expect(letterboxd).toHaveTextContent('1 204 512 notes');
    expect(inDocumentOrder([within(scores).getByText('TMDB'), link])).toBe(true);
  });

  it('shows no Letterboxd rating for a film Letterboxd does not rate', async () => {
    const asked = vi.fn();
    server.use(
      authMeGuestHandler,
      detailsHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/letterboxd-rating`, () => {
        asked();
        return apiJson<'LetterboxdRatingResponse'>({ rating: null });
      })
    );
    renderPage();

    const scores = await screen.findByLabelText('Notes');
    await waitFor(() => expect(asked).toHaveBeenCalled());
    expect(within(scores).queryByText('Letterboxd')).not.toBeInTheDocument();
  });

  it('drops a Letterboxd rating whose link leads anywhere but a film page on Letterboxd', async () => {
    const asked = vi.fn();
    server.use(
      authMeGuestHandler,
      detailsHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/letterboxd-rating`, () => {
        asked();
        return apiJson<'LetterboxdRatingResponse'>({
          rating: { average: 4.1, count: 900, url: 'https://example.com/film/dune-2021/' },
        });
      })
    );
    renderPage();

    const scores = await screen.findByLabelText('Notes');
    await waitFor(() => expect(asked).toHaveBeenCalled());
    expect(within(scores).queryByText('Letterboxd')).not.toBeInTheDocument();
  });

  it('never asks Letterboxd about a series', async () => {
    const asked = vi.fn();
    server.use(
      authMeGuestHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/1399/details`, () =>
        apiJson<'MovieDetailsResponse'>({
          ...dune,
          tmdbId: 1399,
          mediaType: 'tv',
          title: 'Game of Thrones',
        })
      ),
      http.get(`${TEST_API_V1}/movies/tmdb/1399/letterboxd-rating`, () => {
        asked();
        return apiJson<'LetterboxdRatingResponse'>({
          rating: { average: 4.5, count: 10, url: 'https://letterboxd.com/film/x/' },
        });
      })
    );
    renderPage('/serie/1399');

    const scores = await screen.findByLabelText('Notes');
    expect(within(scores).queryByText('Letterboxd')).not.toBeInTheDocument();
    expect(asked).not.toHaveBeenCalled();
  });

  it('shows no warning for a film without any', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Dune' });
    expect(screen.queryByRole('list', { name: 'Avertissements' })).not.toBeInTheDocument();
  });

  it('remembers the film among the pages opened recently, once whatever its title language', async () => {
    forgetRecentPages();
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Dune' });

    expect(readRecentPages()[0]).toMatchObject({
      to: '/film/438631',
      label: 'Dune',
      kind: 'movie',
    });
  });

  it('lays out the synopsis, videos, cast, crew and details', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    expect(await screen.findByText(LONG_OVERVIEW)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Lire «\u00a0Bande-annonce officielle\u00a0»' })
    ).toBeInTheDocument();
    expect(screen.getByText('Chani')).toBeInTheDocument();
    const crew = screen.getByRole('region', { name: 'Équipe' });
    expect(within(crew).getByText('Musique')).toBeInTheDocument();
    expect(within(crew).getByText('Hans Zimmer')).toBeInTheDocument();
    const infos = screen.getByRole('region', { name: 'Infos' });
    expect(within(infos).getByText('Anglais')).toBeInTheDocument();
    expect(within(infos).getByText('États-Unis, Canada')).toBeInTheDocument();
    expect(within(infos).getByText('Tous publics')).toBeInTheDocument();
  });

  it('gives the French release, the box office and the studios among the details', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    const infos = await screen.findByRole('region', { name: 'Infos' });
    expect(within(infos).getByText('Sortie en France')).toBeInTheDocument();
    expect(within(infos).getByText('15 septembre 2021')).toBeInTheDocument();
    expect(within(infos).queryByText('Sortie')).toBeNull();
    expect(within(infos).getByText('Box-office')).toBeInTheDocument();
    expect(within(infos).getByText(/^402\sM\s?\$$/u)).toBeInTheDocument();
    expect(within(infos).getByText('Studios')).toBeInTheDocument();
    expect(within(infos).getByText('Legendary Pictures')).toBeInTheDocument();
  });

  it('falls back on the first release when the film never came out in French theatres', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({ ...dune, frenchReleaseDate: null })
      ),
      showcaseHandler
    );
    renderPage();

    const infos = await screen.findByRole('region', { name: 'Infos' });
    expect(within(infos).getByText('Sortie')).toBeInTheDocument();
    expect(within(infos).queryByText('Sortie en France')).toBeNull();
  });

  it('announces a film still to come with its date in French theatres', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({
          ...dune,
          releaseDate: '2099-02-11',
          frenchReleaseDate: '2099-02-18',
        })
      ),
      showcaseHandler
    );
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const hero = title.closest('header')!;
    expect(within(hero).getByText('Au cinéma le 18 février 2099')).toBeInTheDocument();
    expect(within(hero).queryByText('2099')).toBeNull();
  });

  it('tells the network, the status and the next episode of a running series', async () => {
    server.use(
      authMeGuestHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/1399/details`, () =>
        apiJson<'MovieDetailsResponse'>({
          ...dune,
          tmdbId: 1399,
          mediaType: 'tv',
          title: 'Game of Thrones',
          frenchReleaseDate: null,
          revenue: null,
          budget: null,
          productionCompanies: [],
          networks: ['HBO'],
          seriesStatus: 'returning',
          nextEpisode: { airDate: '2099-02-18', seasonNumber: 2, episodeNumber: 5 },
        })
      )
    );
    renderPage('/serie/1399');

    const infos = await screen.findByRole('region', { name: 'Infos' });
    expect(within(infos).getByText('Chaîne')).toBeInTheDocument();
    expect(within(infos).getByText('HBO')).toBeInTheDocument();
    expect(within(infos).getByText('Statut')).toBeInTheDocument();
    expect(within(infos).getByText('En cours')).toBeInTheDocument();
    expect(within(infos).getByText('Prochain épisode')).toBeInTheDocument();
    expect(within(infos).getByText('18 février 2099 (saison 2, épisode 5)')).toBeInTheDocument();
  });

  it('shows the saga with this film marked, the director and similar films', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    const saga = await screen.findByRole('region', { name: 'La saga Dune' });
    expect(within(saga).getByText('Ce film')).toBeInTheDocument();
    expect(
      await screen.findByRole('region', { name: 'Du même réalisateur, Denis Villeneuve' })
    ).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Films similaires' })).toBeInTheDocument();
  });

  it('offers a guest to propose the film to a night through a new account', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    expect(
      await screen.findByRole('link', { name: 'Proposer ce film à une soirée' })
    ).toHaveAttribute('href', `/register?returnTo=${encodeURIComponent('/film/438631-dune')}`);
    expect(screen.queryByRole('button', { name: /proposer dans une soirée/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Je l’ai vu' })).toBeNull();
  });

  it('tells a guest without any night what a night is, with a way in', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    const card = await screen.findByRole('region', { name: 'Une soirée ciné à plusieurs\u00a0?' });
    expect(within(card).getByText(/la roue choisit/i)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      `/register?returnTo=${encodeURIComponent('/film/438631-dune')}`
    );
    expect(within(card).getByRole('link', { name: 'J’ai déjà un compte' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent('/film/438631-dune')}`
    );
    expect(screen.queryByRole('region', { name: 'Dans vos soirées' })).toBeNull();
  });

  it('names the friends who saw the film and lists their ratings', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      detailsHandler,
      showcaseHandler,
      ...createWatchedHandlers(),
      nightsHandler({}),
      http.get(`${TEST_API_V1}/movies/tmdb/438631/friends-watched`, ({ request }) =>
        new URL(request.url).searchParams.get('mediaType') === 'movie'
          ? apiJson<'FriendsWatchedResponse'>({
              friends: [
                { handle: 'lea', displayName: 'Léa', avatarId: 'a1', avatarFrame: null, rating: 8 },
                {
                  handle: 'tom',
                  displayName: 'Tom',
                  avatarId: 'a2',
                  avatarFrame: null,
                  rating: null,
                },
              ],
            })
          : apiJson<'FriendsWatchedResponse'>({ friends: [] })
      )
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Vu par Léa et Tom, de vos amis' }));

    const dialog = await screen.findByRole('dialog', { name: 'Vu par vos amis' });
    const lea = within(dialog).getByRole('link', { name: /Léa/ });
    expect(lea).toHaveAttribute('href', '/u/lea');
    expect(within(dialog).getByText('8/10')).toBeInTheDocument();
    expect(within(dialog).getByText('Pas noté')).toBeInTheDocument();
  });

  it('says nothing about friends to a visitor', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeInTheDocument();
    expect(screen.queryByText(/de vos amis/)).toBeNull();
  });

  it('tells a signed in member how the film did in their nights', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      detailsHandler,
      showcaseHandler,
      ...createWatchedHandlers(),
      nightsHandler({
        nights: [
          {
            slug: 'Ab3x',
            title: 'Ciné-club du mercredi',
            date: '2026-09-13',
            isWinner: true,
            isFinished: true,
            recapSlug: 'r7Kq',
            proposerPseudo: 'Léa',
          },
        ],
        proposalCount: 2,
        winCount: 1,
        rating: { average: 8.4, count: 6 },
        seenBy: [
          { pseudo: 'Léa', avatarId: null, avatarFrame: null },
          { pseudo: 'Hugo', avatarId: null, avatarFrame: null },
        ],
        seenCount: 4,
      })
    );
    renderPage();

    expect(await screen.findByText('Proposé dans 2 soirées')).toBeInTheDocument();
    const nights = screen.getByRole('region', { name: 'Dans vos soirées' });
    expect(
      within(nights).getByRole('link', { name: /gagnant à ciné-club du mercredi/i })
    ).toHaveAttribute('href', '/e/Ab3x');
    expect(within(nights).getByRole('link', { name: 'Voir le récap' })).toHaveAttribute(
      'href',
      '/r/r7Kq'
    );
    expect(
      within(nights).getByText('Noté 8,4/10 par 6 personnes après la séance')
    ).toBeInTheDocument();
    expect(within(nights).getByText('Vu par Léa, Hugo et 2 autres')).toBeInTheDocument();
    expect(screen.getByText('Vos soirées')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /proposer dans une soirée/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'À voir' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Listes' })).toBeInTheDocument();
  });

  it('adds the film to a list from the lists action', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      detailsHandler,
      showcaseHandler,
      ...createWatchedHandlers(),
      nightsHandler({}),
      ...createListsHandlers([{ id: 'l1', name: 'Science-fiction' }])
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Listes' }));
    await user.click(await screen.findByRole('menuitemcheckbox', { name: /science-fiction/i }));

    expect(await screen.findByRole('button', { name: /dans 1 liste/i })).toBeInTheDocument();
  });

  it.each([
    ['a phone', true],
    ['a computer', false],
  ])(
    'lays out one main action then À voir, seen, favorite, lists and share on %s',
    async (_device, phone) => {
      stubMatchMedia((query) => phone && query.includes('max-width'));
      server.use(...signedInWith());
      renderPage();

      await screen.findByRole('button', { name: 'Je l’ai vu' });
      const buttons = [
        /proposer dans une soirée/i,
        /^à voir$/i,
        /^je l’ai vu$/i,
        /^favori$/i,
        /^listes$/i,
        /^partager$/i,
      ].map((name) => screen.getByRole('button', { name }));
      expect(inDocumentOrder(buttons)).toBe(true);
      expect(screen.queryByRole('link', { name: 'Proposer ce film à une soirée' })).toBeNull();
      expect(screen.queryByRole('region', { name: 'Une soirée ciné à plusieurs ?' })).toBeNull();
      vi.unstubAllGlobals();
    }
  );

  it('plays the trailer from the poster, ahead of the title', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    const user = userEvent.setup();
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const trailer = screen.getByRole('button', { name: 'Bande-annonce' });
    expect(inDocumentOrder([trailer, title])).toBe(true);

    await user.click(trailer);

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('leaves the original title to the details card and puts the genres among the facts', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({ ...dune, originalTitle: 'Dune: Part One' })
      ),
      showcaseHandler
    );
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const hero = title.closest('header')!;
    expect(within(hero).queryByText(/dune: part one/i)).toBeNull();
    const infos = screen.getByRole('region', { name: 'Infos' });
    expect(within(infos).getByText('Dune: Part One')).toBeInTheDocument();
    expect(within(hero).getByText('Science-Fiction, Aventure').parentElement).toBe(
      within(hero).getByText('2021').parentElement
    );
  });

  it('marks the film seen elsewhere, the button turning to Vu and the rating showing up', async () => {
    let marked: Record<string, unknown> | null = null;
    const statusNow = (): ApiSchemas['WatchedStatusResponse'] => ({
      status: marked ? 'elsewhere' : 'none',
      watchedAt: marked ? '2026-11-13T10:00:00Z' : null,
      rating: null,
      nightSlug: null,
      nightTitle: null,
    });
    server.use(
      http.post(`${TEST_API_V1}/watched`, async ({ request }) => {
        marked = (await request.json()) as Record<string, unknown>;
        return apiJson<'WatchedStatusResponse'>(statusNow());
      }),
      http.get(`${TEST_API_V1}/watched/:tmdbId`, () =>
        apiJson<'WatchedStatusResponse'>(statusNow())
      ),
      ...signedInWith()
    );
    const user = userEvent.setup();
    renderPage();

    const seen = await screen.findByRole('button', { name: 'Je l’ai vu' });
    expect(seen).not.toHaveAttribute('aria-pressed');
    expect(screen.queryByText('Votre note')).toBeNull();

    await user.click(seen);

    expect(await screen.findByRole('button', { name: 'Vu' })).not.toHaveAttribute('aria-pressed');
    expect(screen.getByRole('group', { name: 'Votre note' })).toBeInTheDocument();
    await waitFor(() =>
      expect(marked).toMatchObject({ tmdbId: 438631, mediaType: 'movie', title: 'Dune' })
    );
  });

  it('takes back the seen elsewhere mark at once from Vu', async () => {
    server.use(
      http.delete(`${TEST_API_V1}/watched/:tmdbId`, () => new Promise<never>(() => undefined)),
      ...signedInWith([DUNE_SEEN_ELSEWHERE])
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Vu' }));

    expect(await screen.findByRole('button', { name: 'Je l’ai vu' })).not.toHaveAttribute(
      'aria-pressed'
    );
    expect(screen.queryByRole('group', { name: 'Votre note' })).toBeNull();
  });

  it('rates a film seen elsewhere next to the TMDB score, in the scale of the reader', async () => {
    let rated: unknown = null;
    const statusNow = (): ApiSchemas['WatchedStatusResponse'] => ({
      status: 'elsewhere',
      watchedAt: '2026-11-01T20:00:00Z',
      rating: rated ? 6 : 8,
      nightSlug: null,
      nightTitle: null,
    });
    server.use(
      http.put(`${TEST_API_V1}/watched/:tmdbId/rating`, async ({ request }) => {
        rated = await request.json();
        return apiJson<'WatchedStatusResponse'>(statusNow());
      }),
      http.get(`${TEST_API_V1}/watched/:tmdbId`, () =>
        apiJson<'WatchedStatusResponse'>(statusNow())
      ),
      ...signedInWith([DUNE_SEEN_ELSEWHERE])
    );
    const user = userEvent.setup();
    renderPage();

    const stars = await screen.findByRole('group', { name: 'Votre note' });
    expect(screen.getByText('8/10')).toBeInTheDocument();

    await user.click(within(stars).getByRole('button', { name: 'Noter 3 étoiles' }));

    await waitFor(() => expect(rated).toEqual({ value: 6 }));
    expect(await screen.findByText('6/10')).toBeInTheDocument();
  });

  it('clears the rating of a film seen elsewhere, the way a night rating is cleared', async () => {
    let cleared: unknown = null;
    const statusNow = (): ApiSchemas['WatchedStatusResponse'] => ({
      status: 'elsewhere',
      watchedAt: '2026-11-01T20:00:00Z',
      rating: cleared ? null : 8,
      nightSlug: null,
      nightTitle: null,
    });
    server.use(
      http.put(`${TEST_API_V1}/watched/:tmdbId/rating`, async ({ request }) => {
        cleared = await request.json();
        return apiJson<'WatchedStatusResponse'>(statusNow());
      }),
      http.get(`${TEST_API_V1}/watched/:tmdbId`, () =>
        apiJson<'WatchedStatusResponse'>(statusNow())
      ),
      ...signedInWith([DUNE_SEEN_ELSEWHERE])
    );
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('8/10')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Effacer' }));

    await waitFor(() => expect(cleared).toEqual({ value: null }));
    await waitFor(() => expect(screen.queryByText('8/10')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Effacer' })).toBeNull();
    expect(screen.getByRole('group', { name: 'Votre note' })).toBeInTheDocument();
  });

  it('offers no way to clear a rating that was never given', async () => {
    server.use(...signedInWith([{ ...DUNE_SEEN_ELSEWHERE, myRating: null }]));
    renderPage();

    expect(await screen.findByRole('group', { name: 'Votre note' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Effacer' })).toBeNull();
  });

  it('tells a film seen at a night instead of the button, its night rating read only', async () => {
    server.use(
      ...signedInWith([
        {
          tmdbId: 438631,
          title: 'Dune',
          source: 'night',
          myRating: 8,
          watchedAt: '2026-10-12T20:00:00Z',
          nightSlug: 'Ab3x',
          nightTitle: 'Ciné-club',
        },
      ])
    );
    renderPage();

    const night = await screen.findByRole('link', { name: /^vu en soirée le 12 oct\./i });
    expect(night).toHaveAttribute('href', '/e/Ab3x');
    expect(screen.queryByRole('button', { name: /^(vu|je l’ai vu)$/i })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Votre note' })).toBeNull();
    expect(
      screen.getByRole('img', { name: 'Votre note de soirée\u00a0: 8/10' })
    ).toBeInTheDocument();
  });

  it('opens the night bar instead of the propose button when coming from a night', async () => {
    server.use(...signedInWith());
    renderPage('/film/438631-dune?soiree=Ab3x');

    expect(await screen.findByText('Barre de la soirée Ab3x')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Dune' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /proposer dans une soirée/i })).toBeNull();
  });

  it('says so when the film does not exist', async () => {
    server.use(
      authMeGuestHandler,
      http.get(
        `${TEST_API_V1}/movies/tmdb/438631/details`,
        () => new HttpResponse(null, { status: 404 })
      )
    );
    renderPage();

    expect(await screen.findByText('Film introuvable')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toContain('Film introuvable'));
    expect(screen.getByRole('link', { name: 'Retour à l’accueil' })).toHaveAttribute('href', '/');
  });

  it('speaks of a series when the series does not exist', async () => {
    server.use(
      authMeGuestHandler,
      http.get(
        `${TEST_API_V1}/movies/tmdb/1399/details`,
        () => new HttpResponse(null, { status: 404 })
      )
    );
    renderPage('/serie/1399');

    expect(await screen.findByText('Série introuvable')).toBeInTheDocument();
    expect(
      screen.getByText('Cette série n’existe pas ou n’est plus disponible.')
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toContain('Série introuvable'));
  });

  it('holds the title, the synopsis and the actions while a deep link loads', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      pendingDetailsHandler,
      showcaseHandler,
      nightsHandler({}),
      ...createWatchedHandlers()
    );
    renderPage();

    expect(await screen.findByRole('button', { name: 'À voir' })).toBeDisabled();
    expect(await screen.findByRole('button', { name: 'Je l’ai vu' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Listes' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /proposer dans une soirée/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Partager' })).toBeDisabled();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Chargement du film…' })
    ).toBeInTheDocument();
    expect(screen.queryByText('Pas encore de synopsis pour ce film.')).toBeNull();
  });

  it('keeps the room of the genres, scores and streaming while a deep link loads', async () => {
    server.use(authMeGuestHandler, pendingDetailsHandler, showcaseHandler);
    renderPage();

    const loading = await screen.findByRole('heading', { level: 1, name: 'Chargement du film…' });
    const pending = loading.closest('header')!.querySelectorAll('[class*="Pending"]');
    expect([...pending].map((element) => element.getAttribute('class'))).toEqual([
      expect.stringContaining('genresPending'),
      expect.stringContaining('scoresPending'),
      expect.stringContaining('streamingPending'),
    ]);
  });

  it('only keeps room for what the card it was opened from did not tell', async () => {
    server.use(authMeGuestHandler, pendingDetailsHandler, showcaseHandler);
    renderPage({
      pathname: '/film/438631-dune',
      state: {
        fromApp: true,
        seed: {
          tmdbId: 438631,
          mediaType: 'movie',
          title: 'Dune',
          genreIds: [878],
          voteAverage: 7.8,
        },
      },
    });

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    const pending = title.closest('header')!.querySelectorAll('[class*="Pending"]');
    expect([...pending].map((element) => element.getAttribute('class'))).toEqual([
      expect.stringContaining('streamingPending'),
    ]);
  });

  it('gives the room back once the details are there', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    const title = await screen.findByRole('heading', { level: 1, name: 'Dune' });
    await screen.findByText('Science-Fiction, Aventure');
    expect(title.closest('header')!.querySelectorAll('[class*="Pending"]')).toHaveLength(0);
  });

  it('shows similar films without waiting for the details', async () => {
    server.use(authMeGuestHandler, pendingDetailsHandler, showcaseHandler);
    renderPage();

    expect(await screen.findByRole('region', { name: 'Films similaires' })).toBeInTheDocument();
  });

  it('keeps the film it was opened with and offers to retry when its details fail', async () => {
    let calls = 0;
    server.use(
      authMeGuestHandler,
      showcaseHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () => {
        calls += 1;
        return calls === 1
          ? new HttpResponse(null, { status: 500 })
          : apiJson<'MovieDetailsResponse'>(dune);
      })
    );
    renderPage(duneSeedEntry);

    expect(screen.getByRole('heading', { level: 1, name: 'Dune' })).toBeInTheDocument();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Impossible de charger ce film.');

    await userEvent.click(within(alert).getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByText(LONG_OVERVIEW)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('stops holding room for the genres, scores and streaming once the details fail', async () => {
    server.use(
      authMeGuestHandler,
      showcaseHandler,
      http.get(
        `${TEST_API_V1}/movies/tmdb/438631/details`,
        () => new HttpResponse(null, { status: 500 })
      )
    );
    renderPage(duneSeedEntry);

    await screen.findByRole('alert');
    const header = screen.getByRole('heading', { level: 1, name: 'Dune' }).closest('header')!;
    expect(header.querySelectorAll('[class*="Pending"]')).toHaveLength(0);
  });

  it('says when the film could not be added to the list', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      detailsHandler,
      showcaseHandler,
      ...createWatchedHandlers(),
      nightsHandler({}),
      http.post(`${TEST_API_V1}/watchlist`, () => apiErrorJson(400, 'validation_failed'))
    );
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Dune' });
    await userEvent.click(await screen.findByRole('button', { name: 'À voir' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('steps back to the night after removing the film from it', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      detailsHandler,
      showcaseHandler,
      ...createWatchedHandlers(),
      nightsHandler({})
    );
    renderPage([
      '/',
      '/e/Ab3x',
      { pathname: '/film/438631-dune', search: '?soiree=Ab3x', state: { fromApp: true } },
    ]);

    await userEvent.click(await screen.findByRole('button', { name: 'Film retiré de la soirée' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/e/Ab3x');

    await userEvent.click(screen.getByRole('button', { name: 'Page précédente du navigateur' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('leaves the film for its night when it was opened from outside the app', async () => {
    server.use(
      signedInHandler,
      watchlistHandler,
      detailsHandler,
      showcaseHandler,
      ...createWatchedHandlers(),
      nightsHandler({})
    );
    renderPage(['/', '/film/438631-dune?soiree=Ab3x']);

    await userEvent.click(await screen.findByRole('button', { name: 'Film retiré de la soirée' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/e/Ab3x');

    await userEvent.click(screen.getByRole('button', { name: 'Page précédente du navigateur' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  it('treats an address without an id as a missing page', () => {
    server.use(authMeGuestHandler);
    renderPage('/film/dune');

    expect(screen.getByRole('heading', { name: /page introuvable/i })).toBeInTheDocument();
  });

  it('keeps the way back readable over the picture of the film', async () => {
    server.use(
      authMeGuestHandler,
      http.get(`${TEST_API_V1}/movies/tmdb/438631/details`, () =>
        apiJson<'MovieDetailsResponse'>({ ...dune, backdropPath: '/dune-backdrop.jpg' })
      ),
      showcaseHandler
    );
    renderPage();

    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Accueil' })).toHaveClass(backLinkStyles.onPoster!)
    );
  });

  it('goes back home when the page was opened from outside the app', async () => {
    server.use(authMeGuestHandler, detailsHandler, showcaseHandler);
    renderPage();

    await userEvent.click(await screen.findByRole('link', { name: 'Accueil' }));

    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  describe('favorite', () => {
    type Favorite = ApiSchemas['FavoriteTitleResponse'];
    const HEAT: Favorite = {
      tmdbId: 949,
      mediaType: 'movie',
      title: 'Heat',
      year: '1995',
      posterPath: null,
    };
    const ALIEN: Favorite = {
      tmdbId: 348,
      mediaType: 'movie',
      title: 'Alien',
      year: '1979',
      posterPath: null,
    };
    const AKIRA: Favorite = {
      tmdbId: 149,
      mediaType: 'movie',
      title: 'Akira',
      year: '1988',
      posterPath: null,
    };
    const DUNE = { tmdbId: 438631, mediaType: 'movie', title: 'Dune', year: '2021' };

    function favoritesServer(initial: Favorite[]) {
      let favorites = [...initial];
      const calls: string[] = [];
      const handlers = [
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>(
            buildUserProfile({
              userId: 'u1',
              displayName: 'Alice',
              emailMasked: 'a***@test.local',
              uiTheme: 'system',
              accentColor: 'default',
              ratingScale: 'ten',
              favorites,
            })
          )
        ),
        http.post(`${TEST_API_V1}/users/me/favorites`, async ({ request }) => {
          const body = (await request.json()) as Favorite;
          calls.push(`add ${body.tmdbId}`);
          favorites = [...favorites, { ...body, posterPath: body.posterPath ?? null }];
          return apiJson<'FavoriteListResponse'>({ items: favorites });
        }),
        http.delete(`${TEST_API_V1}/users/me/favorites/:tmdbId`, ({ params }) => {
          calls.push(`remove ${String(params.tmdbId)}`);
          favorites = favorites.filter((favorite) => String(favorite.tmdbId) !== params.tmdbId);
          return apiJson<'FavoriteListResponse'>({ items: favorites });
        }),
      ];
      return { handlers, calls };
    }

    it('adds the film to the profile favorites, then takes it out', async () => {
      const user = userEvent.setup();
      const { handlers, calls } = favoritesServer([HEAT]);
      server.use(...handlers, ...signedInWith());
      renderPage();

      const toggle = await screen.findByRole('button', { name: 'Favori' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await user.click(toggle);
      await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'));

      await user.click(toggle);
      await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'false'));
      expect(calls).toEqual([`add ${DUNE.tmdbId}`, `remove ${DUNE.tmdbId}`]);
    });

    it('taps the phone when I keep, mark as seen or star the film', async () => {
      const vibrate = stubVibrate();
      const user = userEvent.setup();
      const { handlers } = favoritesServer([]);
      server.use(
        http.post(`${TEST_API_V1}/watchlist`, () => new Promise<never>(() => undefined)),
        ...handlers,
        ...signedInWith()
      );
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'À voir' }));
      await user.click(screen.getByRole('button', { name: 'Je l’ai vu' }));
      await user.click(screen.getByRole('button', { name: 'Favori' }));

      expect(vibrate.mock.calls).toEqual([[10], [10], [10]]);
      removeVibrate();
    });

    it('asks which favorite to replace once the three places are taken', async () => {
      const user = userEvent.setup();
      const { handlers, calls } = favoritesServer([HEAT, ALIEN, AKIRA]);
      server.use(...handlers, ...signedInWith());
      renderPage();

      const toggle = await screen.findByRole('button', { name: 'Favori' });
      await user.click(toggle);

      const dialog = await screen.findByRole('dialog', { name: 'Remplacer un favori' });
      expect(
        within(dialog).getByText('Vos trois favoris sont choisis. Lequel laisse sa place à Dune ?')
      ).toBeInTheDocument();
      const replace = within(dialog).getByRole('button', { name: 'Remplacer' });
      expect(replace).toBeDisabled();
      await user.click(within(dialog).getByRole('radio', { name: /Alien/ }));
      await user.click(replace);

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(calls).toEqual([`remove ${ALIEN.tmdbId}`, `add ${DUNE.tmdbId}`]);
    });

    it('keeps the three favorites when the choice is cancelled', async () => {
      const user = userEvent.setup();
      const { handlers, calls } = favoritesServer([HEAT, ALIEN, AKIRA]);
      server.use(...handlers, ...signedInWith());
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Favori' }));
      const dialog = await screen.findByRole('dialog', { name: 'Remplacer un favori' });
      await user.click(within(dialog).getByRole('button', { name: 'Annuler' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(calls).toEqual([]);
    });
  });
});
