import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import type { EventMoviesSectionProps } from '@/features/events/pages/event-detail/EventMoviesSection';

const track = vi.fn();
vi.mock('@/shared/hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track }),
}));

import EventMoviesSection from '@/features/events/pages/event-detail/EventMoviesSection';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { stubHoverCapability, stubMatchMedia } from '@/test-utils/matchMedia';
import { TEST_API_V1, mockWatchlistItem, type MockWatchlistItem } from '@/mocks/handlers';
import { MOVIE_PAGE_CHUNK } from '@/app/moviePageChunk';
import type { EventData } from '@/features/events/types';
import type { MovieData } from '@/shared/types/movie';

const authedUserHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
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

function watchlistHandler(items: MockWatchlistItem[]) {
  return http.get(`${TEST_API_V1}/watchlist`, () =>
    apiJson<'WatchlistResponse'>({
      items: items.map(mockWatchlistItem),
      total: items.length,
      hasMore: false,
    })
  );
}

const EVENT: EventData = {
  id: 'evt1',
  title: 'Soirée ciné',
  date: '2035-08-01',
  time: '22:00',
  slug: 'soiree-cine',
  isFinished: false,
  myParticipant: { id: 'p1', pseudo: 'Alice' },
  participants: [],
};

const MOVIE: MovieData = {
  id: 'm1',
  eventId: 'evt1',
  participantId: 'p1',
  tmdbId: 42,
  mediaType: 'movie',
  title: 'Matrix',
  year: '1999',
  posterPath: null,
  proposerPseudo: 'Alice',
  score: 0,
  up: 0,
  down: 0,
  voteAverage: 8.3,
  runtimeMinutes: 136,
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderSection(
  props: {
    movies?: MovieData[];
    watchlistItems?: unknown[];
    event?: EventData;
    refreshAll?: () => void;
    moviesQuery?: EventMoviesSectionProps['moviesQuery'];
    actionError?: string | null;
    viewMode?: 'grid' | 'list';
    winnerMovieIds?: string[];
    onRequestRemove?: (movie: MovieData) => void;
    participant?: { participantId: string; pseudo: string } | null;
    onAddMovieOpenChange?: (open: boolean) => void;
    withLocation?: boolean;
    addMovieOpen?: boolean;
    client?: QueryClient;
  } = {}
) {
  return render(
    <AppTestProviders client={props.client}>
      <MemoryRouter initialEntries={['/e/soiree-cine']}>
        <EventMoviesSection
          slug="soiree-cine"
          event={props.event ?? EVENT}
          participant={
            props.participant === undefined
              ? { participantId: 'p1', pseudo: 'Alice' }
              : props.participant
          }
          movies={props.movies ?? [MOVIE]}
          moviesQuery={
            props.moviesQuery ?? {
              data: props.movies ?? [MOVIE],
              isPending: false,
              isError: false,
              isSuccess: true,
              error: null,
              refetch: vi.fn(),
            }
          }
          actionError={props.actionError ?? null}
          onDismissActionError={() => undefined}
          setActionError={() => undefined}
          refreshAll={props.refreshAll ?? (() => undefined)}
          onRequestRemove={props.onRequestRemove ?? (() => undefined)}
          viewMode={props.viewMode ?? 'grid'}
          addMovieOpen={props.addMovieOpen ?? false}
          onAddMovieOpenChange={props.onAddMovieOpenChange ?? (() => undefined)}
          addMovieTriggerRef={{ current: null }}
          winnerMovieIds={props.winnerMovieIds}
        />
        {props.withLocation ? <LocationProbe /> : null}
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('EventMoviesSection (MSW)', () => {
  const server = setupServer();

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => track.mockReset());
  afterEach(() => {
    server.resetHandlers();
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });
  afterAll(() => server.close());

  describe('empty state', () => {
    it('invites a participant to propose the first movie, with the button inside', async () => {
      const user = userEvent.setup();
      server.use(authedUserHandler, watchlistHandler([]));
      const onAddMovieOpenChange = vi.fn();
      renderSection({ movies: [], onAddMovieOpenChange });

      expect(screen.getByText('Aucun film proposé')).toBeInTheDocument();
      expect(
        screen.getByText('Proposez le premier film, la roue viendra ensuite.')
      ).toBeInTheDocument();
      await user.click(
        within(screen.getByRole('region', { name: 'Films proposés' })).getByRole('button', {
          name: 'Proposer un film',
        })
      );
      expect(onAddMovieOpenChange).toHaveBeenCalledWith(true);
    });

    it('asks a host alone on the night to invite friends, with the link to copy', async () => {
      const user = userEvent.setup();
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({
        movies: [],
        event: {
          ...EVENT,
          isHost: true,
          participantCount: 1,
          participants: [{ id: 'p1', pseudo: 'Alice', isCreator: true }],
        },
      });

      const invite = screen.getByRole('region', { name: 'Invitez vos amis' });
      expect(within(invite).getByText(/\/e\/soiree-cine$/)).toBeInTheDocument();
      expect(
        screen.queryByText('Proposez le premier film, la roue viendra ensuite.')
      ).not.toBeInTheDocument();
      expect(
        within(screen.getByRole('region', { name: 'Films proposés' })).getByRole('button', {
          name: 'Proposer un film',
        })
      ).toBeInTheDocument();

      await user.click(within(invite).getByRole('button', { name: 'Copier' }));

      expect(await navigator.clipboard.readText()).toBe(
        `${globalThis.location.origin}/e/soiree-cine`
      );
      expect(within(invite).getByRole('button', { name: 'Copié' })).toBeInTheDocument();
    });

    it('keeps inviting a host alone once a movie is proposed, and stops once a friend joins', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      const alone: EventData = {
        ...EVENT,
        isHost: true,
        participantCount: 1,
        participants: [{ id: 'p1', pseudo: 'Alice', isCreator: true }],
      };
      const { unmount } = renderSection({ event: alone });
      expect(screen.getByRole('region', { name: 'Invitez vos amis' })).toBeInTheDocument();
      unmount();

      renderSection({
        event: {
          ...alone,
          participantCount: 2,
          participants: [...(alone.participants ?? []), { id: 'p2', pseudo: 'Bob' }],
        },
      });
      expect(screen.queryByRole('region', { name: 'Invitez vos amis' })).toBeNull();
    });

    it('leaves a guest with the usual empty state, without the invitation', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ movies: [], event: { ...EVENT, isHost: false, participantCount: 1 } });

      expect(screen.queryByRole('region', { name: 'Invitez vos amis' })).toBeNull();
      expect(
        screen.getByText('Proposez le premier film, la roue viendra ensuite.')
      ).toBeInTheDocument();
    });

    it('tells a visitor to join first and offers no proposal button', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ movies: [], participant: null });

      expect(
        screen.getByText('Rejoignez la soirée pour proposer le premier film.')
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Proposer un film' })).not.toBeInTheDocument();
    });

    it('shows nothing for a finished movie night, the closed state speaks instead', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ movies: [], event: { ...EVENT, isFinished: true } });

      expect(screen.queryByText('Aucun film proposé')).not.toBeInTheDocument();
    });
  });

  it.each(['grid', 'list'] as const)(
    'draws no coloured ring around the avatar of who proposed a film (%s)',
    (viewMode) => {
      const { container } = renderSection({
        viewMode,
        event: { ...EVENT, participants: [{ id: 'p1', pseudo: 'Alice', accentColor: 'pink' }] },
      });

      expect(container.querySelector('.accent-pink')).toBeNull();
    }
  );

  it('adds a movie to the watchlist with vote/runtime from the movie night page', async () => {
    stubHoverCapability();
    let addedBody: Record<string, unknown> | null = null;
    server.use(
      authedUserHandler,
      watchlistHandler([]),
      http.post(`${TEST_API_V1}/watchlist`, async ({ request }) => {
        addedBody = (await request.json()) as Record<string, unknown>;
        return apiJson<'WatchlistItemResponse'>(
          mockWatchlistItem({ tmdbId: 42, title: 'Matrix', year: '1999' }),
          { status: 201 }
        );
      })
    );

    renderSection();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
    await user.click(await screen.findByRole('menuitem', { name: /ajouter à ma liste/i }));

    await waitFor(() => expect(addedBody).not.toBeNull());
    expect(addedBody).toMatchObject({
      tmdbId: 42,
      voteAverage: 8.3,
      runtimeMinutes: 136,
    });
  });

  it('removes a movie from the watchlist from the movie night page', async () => {
    stubHoverCapability();
    let removeCalled = false;
    server.use(
      authedUserHandler,
      watchlistHandler([
        {
          tmdbId: 42,
          mediaType: 'movie',
          title: 'Matrix',
          year: '1999',
          posterPath: null,
          createdAt: '2026-01-01T00:00:00Z',
        },
      ]),
      http.delete(`${TEST_API_V1}/watchlist/42`, () => {
        removeCalled = true;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderSection();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
    await user.click(await screen.findByRole('menuitem', { name: /retirer de ma liste/i }));

    await waitFor(() => expect(removeCalled).toBe(true));
  });
  it('the host excludes a movie from the draw through the card menu', async () => {
    stubHoverCapability();
    let excludedBody: Record<string, unknown> | null = null;
    const refreshAll = vi.fn();
    server.use(
      authedUserHandler,
      watchlistHandler([]),
      http.put(
        `${TEST_API_V1}/events/soiree-cine/movies/m1/wheel-exclusion`,
        async ({ request }) => {
          excludedBody = (await request.json()) as Record<string, unknown>;
          return new HttpResponse(null, { status: 204 });
        }
      )
    );

    renderSection({ event: { ...EVENT, isHost: true }, refreshAll });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
    await user.click(await screen.findByRole('menuitem', { name: /exclure du tirage/i }));

    await waitFor(() => expect(excludedBody).toEqual({ excluded: true }));
    await waitFor(() => expect(refreshAll).toHaveBeenCalled());
  });

  it('removing a movie from the card menu asks for confirmation instead of removing it directly', async () => {
    stubHoverCapability();
    let removeCalled = false;
    server.use(
      authedUserHandler,
      watchlistHandler([]),
      http.delete(`${TEST_API_V1}/events/soiree-cine/movies/m1`, () => {
        removeCalled = true;
        return new HttpResponse(null, { status: 204 });
      })
    );

    const onRequestRemove = vi.fn();
    renderSection({ onRequestRemove });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
    await user.click(await screen.findByRole('menuitem', { name: /^retirer matrix$/i }));

    expect(onRequestRemove).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1' }));
    expect(removeCalled).toBe(false);
  });

  it('a non-host participant has no exclusion action', async () => {
    stubHoverCapability();
    server.use(authedUserHandler, watchlistHandler([]));

    renderSection();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
    expect(screen.queryByRole('menuitem', { name: /tirage/i })).not.toBeInTheDocument();
  });

  it('without hover capability: the kebab stays, the poster still opens the film page', async () => {
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({ withLocation: true });
    const user = userEvent.setup();

    expect(await screen.findByRole('heading', { name: 'Matrix' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /plus d.actions.*matrix/i })).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /voir les détails de «\u00a0matrix\u00a0»/i })
    );
    expect(screen.getByTestId('location')).toHaveTextContent('/film/42-matrix?soiree=soiree-cine');
  });

  it('hover, host: the kebab lists the items in the unified order', async () => {
    stubHoverCapability();
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({ event: { ...EVENT, isHost: true } });
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
    const names = screen
      .getAllByRole('menuitem')
      .map((item) => item.getAttribute('aria-label') ?? item.textContent);
    expect(names).toEqual([
      'Voir les détails',
      'Ajouter à ma liste',
      'Exclure du tirage',
      'Ouvrir sur Letterboxd',
      'Retirer Matrix',
    ]);
    expect(
      screen.queryByRole('menuitem', { name: /proposer dans une soirée/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /imdb|allociné|tmdb/i })).not.toBeInTheDocument();
  });

  it('affiche le chargement et le bandeau d’erreur', () => {
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({
      moviesQuery: {
        data: undefined,
        isPending: true,
        isError: false,
        isSuccess: false,
        error: null,
        refetch: vi.fn(),
      },
      actionError: 'Vote impossible',
      movies: [],
    });

    expect(screen.getByText(/chargement des films/i)).toBeInTheDocument();
    expect(screen.getByText('Vote impossible')).toBeInTheDocument();
  });

  it('comes back from a film page on the sort picked for the night', async () => {
    server.use(authedUserHandler, watchlistHandler([]));
    const second: MovieData = { ...MOVIE, id: 'm2', title: 'Inception', score: 4 };
    const user = userEvent.setup();
    const first = renderSection({ movies: [MOVIE, second], viewMode: 'grid' });
    await user.click(screen.getByRole('button', { name: /^durée$/i }));
    first.unmount();

    renderSection({ movies: [MOVIE, second], viewMode: 'grid' });

    expect(screen.getByRole('button', { name: /^durée$/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('loads the film page code while the browser is idle', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      callback();
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const loadMoviePage = vi.spyOn(MOVIE_PAGE_CHUNK, 'load').mockResolvedValue({} as never);
    server.use(authedUserHandler, watchlistHandler([]));

    renderSection();

    await waitFor(() => expect(loadMoviePage).toHaveBeenCalled());
    loadMoviePage.mockRestore();
  });

  it('permet de trier en vue grille', async () => {
    server.use(authedUserHandler, watchlistHandler([]));
    const second: MovieData = { ...MOVIE, id: 'm2', title: 'Inception', score: 4 };
    renderSection({
      movies: [MOVIE, second],
      viewMode: 'grid',
    });
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /^votes$/i }));
    expect(screen.getByRole('button', { name: /^votes$/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('offers no grid/list toggle on mobile and lays the movies out as a list whatever is stored', () => {
    stubMatchMedia(true);
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({ movies: [MOVIE], viewMode: 'grid' });

    expect(screen.queryByRole('button', { name: /affichage liste/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /plus d.actions.*matrix/i })).toHaveAttribute(
      'aria-haspopup',
      'menu'
    );
  });

  it('on mobile, shows the film sheets with an eye toggle without text', () => {
    stubMatchMedia(true);
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({ movies: [MOVIE, { ...MOVIE, id: 'm2', title: 'Alien', seenCount: 2 }] });

    expect(
      screen.getByRole('button', { name: /marquer «\u00a0déjà vu\u00a0» pour matrix/i })
    ).toHaveTextContent('');
    expect(screen.getAllByText('Proposé par')).toHaveLength(2);
  });

  it('does not show the grid/list toggle on desktop (moved to the header)', () => {
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({ movies: [MOVIE], viewMode: 'grid' });

    expect(screen.queryByRole('button', { name: /affichage liste/i })).not.toBeInTheDocument();
  });

  it('affiche le tri en vue liste sur mobile (colonnes triables absentes sur mobile)', () => {
    stubMatchMedia(true);
    server.use(authedUserHandler, watchlistHandler([]));
    const second: MovieData = { ...MOVIE, id: 'm2', title: 'Inception', score: 4 };
    renderSection({ movies: [MOVIE, second], viewMode: 'list' });

    expect(screen.getByRole('button', { name: /^votes/i })).toBeInTheDocument();
  });

  it('between the phone and the wide screen, lays the list out in compact rows sorted by the menu', () => {
    stubMatchMedia((query) => query === '(max-width: 63.9375rem)');
    server.use(authedUserHandler, watchlistHandler([]));
    const second: MovieData = { ...MOVIE, id: 'm2', title: 'Inception', score: 4 };
    renderSection({ movies: [MOVIE, second], viewMode: 'list' });

    expect(screen.getByRole('button', { name: /^votes/i })).toBeInTheDocument();
    expect(screen.queryByTestId('movie-rank')).not.toBeInTheDocument();
  });

  it('keeps the grid on a tablet when it is the stored view', () => {
    stubMatchMedia((query) => query === '(max-width: 63.9375rem)');
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({ movies: [MOVIE], viewMode: 'grid' });

    expect(screen.queryByTestId('movie-rank')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: MOVIE.title })).toBeInTheDocument();
  });

  it("n'affiche pas le composant de tri en vue liste sur desktop (colonnes triables au clic)", () => {
    server.use(authedUserHandler, watchlistHandler([]));
    const second: MovieData = { ...MOVIE, id: 'm2', title: 'Inception', score: 4 };
    renderSection({ movies: [MOVIE, second], viewMode: 'list' });

    expect(screen.queryByRole('toolbar', { name: /trier par/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^votes$/i })).not.toBeInTheDocument();
  });

  it('pins the winning movie at the top and shows its badge', () => {
    server.use(authedUserHandler, watchlistHandler([]));
    const later: MovieData = {
      ...MOVIE,
      id: 'm2',
      title: 'Inception',
      createdAt: '2030-01-02',
    };
    const earlier: MovieData = { ...MOVIE, createdAt: '2030-01-01' };
    renderSection({
      movies: [earlier, later],
      viewMode: 'list',
      winnerMovieIds: ['m2'],
    });

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings[0]).toHaveTextContent('Inception');
    expect(screen.getByRole('img', { name: 'Film gagnant' })).toBeInTheDocument();
  });

  it('sorts the movies by title, from A to Z', async () => {
    server.use(authedUserHandler, watchlistHandler([]));
    const whiplash: MovieData = { ...MOVIE, id: 'm2', title: 'Whiplash', score: 9 };
    const amelie: MovieData = { ...MOVIE, id: 'm3', title: 'Amélie', score: 1 };
    renderSection({ movies: [MOVIE, whiplash, amelie], viewMode: 'grid' });

    await userEvent.setup().click(screen.getByRole('button', { name: /^titre$/i }));

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((heading) => heading.textContent)).toEqual([
      'Amélie',
      'Matrix',
      'Whiplash',
    ]);
  });

  it('tells who proposes the age limit of the night', async () => {
    server.use(authedUserHandler, watchlistHandler([]));
    renderSection({
      event: { ...EVENT, config: { ...EVENT.config!, maxAgeRating: 0 } },
      addMovieOpen: true,
    });

    expect(await screen.findByText('Âge maximal : Tous publics.')).toBeInTheDocument();
  });

  describe('night that shows the Letterboxd ratings', () => {
    const LETTERBOXD_NIGHT: EventData = {
      ...EVENT,
      config: {
        theme: null,
        maxProposalsPerParticipant: null,
        maxParticipants: null,
        wheelMode: 'weightedByVotes',
        winnerCount: 1,
        letterboxdRatings: true,
      },
    };
    const letterboxdHandler = (averages: Record<number, number | null>) =>
      http.get(`${TEST_API_V1}/movies/tmdb/:tmdbId/letterboxd-rating`, ({ params }) => {
        const average = averages[Number(params.tmdbId)] ?? null;
        return apiJson<'LetterboxdRatingResponse'>({
          rating:
            average === null
              ? null
              : {
                  average,
                  count: 1000,
                  url: `https://letterboxd.com/film/film-${String(params.tmdbId)}/`,
                },
        });
      });

    it('shows the Letterboxd rating of each movie instead of the TMDB one', async () => {
      server.use(authedUserHandler, watchlistHandler([]), letterboxdHandler({ 42: 3.9 }));
      renderSection({ event: LETTERBOXD_NIGHT, viewMode: 'grid' });

      await waitFor(() =>
        expect(screen.getByTitle('Note moyenne Letterboxd')).toHaveTextContent('7,8')
      );
      expect(screen.queryByTitle('Note moyenne TMDB (indicatif)')).not.toBeInTheDocument();
    });

    it('sorts by the Letterboxd rating, a movie without one last', async () => {
      server.use(
        authedUserHandler,
        watchlistHandler([]),
        letterboxdHandler({ 42: 3.1, 43: 4.4, 44: null })
      );
      const whiplash: MovieData = {
        ...MOVIE,
        id: 'm2',
        tmdbId: 43,
        title: 'Whiplash',
        voteAverage: 5,
      };
      const amelie: MovieData = {
        ...MOVIE,
        id: 'm3',
        tmdbId: 44,
        title: 'Amélie',
        voteAverage: 9.9,
      };
      renderSection({
        event: LETTERBOXD_NIGHT,
        movies: [MOVIE, whiplash, amelie],
        viewMode: 'grid',
      });
      await waitFor(() => expect(screen.getAllByTitle('Note moyenne Letterboxd')).toHaveLength(2));

      const user = userEvent.setup();
      const titles = () =>
        screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
      await user.click(screen.getByRole('button', { name: /^note$/i }));
      expect(titles()).toEqual(['Whiplash', 'Matrix', 'Amélie']);

      await user.click(screen.getByRole('button', { name: /^note$/i }));
      expect(titles()).toEqual(['Matrix', 'Whiplash', 'Amélie']);
    });

    it('keeps the TMDB rating in a night that did not pick Letterboxd', async () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ viewMode: 'grid' });

      await waitFor(() =>
        expect(screen.getByTitle('Note moyenne TMDB (indicatif)')).toHaveTextContent('8,3')
      );
    });
  });

  describe('night that hides who proposed what', () => {
    const ANONYMOUS_NIGHT: EventData = {
      ...EVENT,
      config: {
        theme: null,
        maxProposalsPerParticipant: null,
        maxParticipants: null,
        wheelMode: 'weightedByVotes',
        winnerCount: 1,
        anonymousProposals: true,
      },
    };
    const SAME_TIME = '2035-07-01T18:00:00Z';
    const SERVED = [
      { ...MOVIE, id: 'm1', title: 'Whiplash', createdAt: SAME_TIME },
      { ...MOVIE, id: 'm2', title: 'Amélie', createdAt: SAME_TIME },
      { ...MOVIE, id: 'm3', title: 'Matrix', createdAt: SAME_TIME },
    ];
    const titles = () =>
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);

    it('replaces the added order with the order the night is served in, both ways', async () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ event: ANONYMOUS_NIGHT, movies: SERVED, viewMode: 'grid' });
      const user = userEvent.setup();

      expect(screen.queryByRole('button', { name: /^ajout$/i })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /^mélange$/i }));
      expect(titles()).toEqual(['Whiplash', 'Amélie', 'Matrix']);

      await user.click(screen.getByRole('button', { name: /^mélange$/i }));
      expect(titles()).toEqual(['Matrix', 'Amélie', 'Whiplash']);
    });

    it('keeps the added order in a night that shows its proposers', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ movies: SERVED, viewMode: 'grid' });

      expect(screen.getByRole('button', { name: /^ajout$/i })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^mélange$/i })).not.toBeInTheDocument();
    });
  });

  it('pins the winners in draw order, not in sort order', () => {
    server.use(authedUserHandler, watchlistHandler([]));
    const second: MovieData = { ...MOVIE, id: 'm2', title: 'Inception', createdAt: '2030-01-02' };
    const third: MovieData = { ...MOVIE, id: 'm3', title: 'Whiplash', createdAt: '2030-01-03' };
    renderSection({
      movies: [MOVIE, second, third],
      viewMode: 'list',
      winnerMovieIds: ['m3', 'm2'],
    });

    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings[0]).toHaveTextContent('Whiplash');
    expect(headings[1]).toHaveTextContent('Inception');
    expect(screen.getByRole('img', { name: 'Gagnant 1' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Gagnant 2' })).toBeInTheDocument();
  });

  it('sends vote_cast after voting for a movie', async () => {
    let voted: Record<string, unknown> | null = null;
    server.use(
      authedUserHandler,
      watchlistHandler([]),
      http.post(`${TEST_API_V1}/events/soiree-cine/movies/m1/vote`, async ({ request }) => {
        voted = (await request.json()) as Record<string, unknown>;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderSection();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /voter pour matrix/i }));

    await waitFor(() => expect(voted).toEqual({ participantId: 'p1', value: 1 }));
    expect(track).toHaveBeenCalledWith('vote_cast', { value: 1 });
  });

  it('sends vote_cast cleared when the same vote is removed', async () => {
    let cleared = false;
    server.use(
      authedUserHandler,
      watchlistHandler([]),
      http.delete(`${TEST_API_V1}/events/soiree-cine/movies/m1/vote`, () => {
        cleared = true;
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderSection({ movies: [{ ...MOVIE, myVote: 1 }] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /retirer mon vote pour/i }));

    await waitFor(() => expect(cleared).toBe(true));
    expect(track).toHaveBeenCalledWith('vote_cast', { value: 1, cleared: true });
  });

  describe('limite de votes', () => {
    const SECOND_MOVIE: MovieData = { ...MOVIE, id: 'm2', tmdbId: 43, title: 'Alien' };
    const limitedEvent = (max: number): EventData => ({
      ...EVENT,
      config: {
        theme: null,
        maxProposalsPerParticipant: null,
        maxParticipants: null,
        maxVotesPerParticipant: max,
        wheelMode: 'weightedByVotes',
        winnerCount: 1,
      },
    });

    it('sous la limite, le vote part normalement', async () => {
      let voted = false;
      server.use(
        authedUserHandler,
        watchlistHandler([]),
        http.post(`${TEST_API_V1}/events/soiree-cine/movies/m2/vote`, () => {
          voted = true;
          return new HttpResponse(null, { status: 204 });
        })
      );
      renderSection({ event: limitedEvent(2), movies: [{ ...MOVIE, myVote: 1 }, SECOND_MOVIE] });
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: /voter pour alien/i }));

      await waitFor(() => expect(voted).toBe(true));
      expect(screen.getByTestId('vote-limit-dialog')).not.toHaveAttribute('open');
    });

    it('affiche le quota de votes du participant', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ event: limitedEvent(2), movies: [{ ...MOVIE, myVote: 1 }, SECOND_MOVIE] });

      expect(screen.getByTestId('vote-quota')).toHaveTextContent('Votes posés : 1 sur 2');
    });

    it('limit reached: the thumbs of the other movies are disabled and explained', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({ event: limitedEvent(1), movies: [{ ...MOVIE, myVote: -1 }, SECOND_MOVIE] });

      const upvote = screen.getByRole('button', { name: /voter pour alien/i });
      expect(upvote).toBeDisabled();
      expect(screen.getByRole('button', { name: /voter contre alien/i })).toBeDisabled();
      expect(
        screen.getByRole('toolbar', { name: /votes pour «\u00a0alien\u00a0»/i })
      ).toHaveAttribute('title', 'Votre vote est posé. Retirez-le pour voter pour ce film.');
      expect(
        screen.getByRole('button', { name: /retirer mon vote contre «\u00a0matrix\u00a0»/i })
      ).toBeEnabled();
      expect(screen.getByTestId('vote-quota')).toHaveTextContent('Votes posés : 1 sur 1');
      expect(screen.getByTestId('vote-limit-dialog')).not.toHaveAttribute('open');
    });

    it('limit reached: removing or changing a vote already cast stays possible', async () => {
      let cleared = false;
      let flipped = false;
      server.use(
        authedUserHandler,
        watchlistHandler([]),
        http.delete(`${TEST_API_V1}/events/soiree-cine/movies/m1/vote`, () => {
          cleared = true;
          return new HttpResponse(null, { status: 204 });
        }),
        http.post(`${TEST_API_V1}/events/soiree-cine/movies/m2/vote`, () => {
          flipped = true;
          return new HttpResponse(null, { status: 204 });
        })
      );
      renderSection({
        event: limitedEvent(2),
        movies: [
          { ...MOVIE, myVote: -1 },
          { ...SECOND_MOVIE, myVote: -1 },
        ],
      });
      const user = userEvent.setup();

      await user.click(
        screen.getByRole('button', { name: /retirer mon vote contre «\u00a0matrix\u00a0»/i })
      );
      await waitFor(() => expect(cleared).toBe(true));

      await user.click(screen.getByRole('button', { name: /voter pour alien/i }));
      await waitFor(() => expect(flipped).toBe(true));
      expect(screen.getByTestId('vote-limit-dialog')).not.toHaveAttribute('open');
    });

    it('a 409 from the API on a new vote opens the window and resynchronises the list', async () => {
      const client = createTestQueryClient();
      client.setQueryData(queryKeys.movies.listFor('soiree-cine', 'p1'), []);
      server.use(
        authedUserHandler,
        watchlistHandler([]),
        http.post(`${TEST_API_V1}/events/soiree-cine/movies/m2/vote`, () =>
          apiErrorJson(409, 'vote-limit-reached')
        )
      );
      renderSection({
        event: limitedEvent(2),
        movies: [{ ...MOVIE, myVote: 1 }, SECOND_MOVIE],
        client,
        viewMode: 'list',
      });
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: /voter pour alien/i }));

      await waitFor(() => expect(screen.getByTestId('vote-limit-dialog')).toHaveAttribute('open'));
      expect(
        client.getQueryState(queryKeys.movies.listFor('soiree-cine', 'p1'))?.isInvalidated
      ).toBe(true);
      expect(screen.queryByText(/limite de 2 vote\(s\)/i)).not.toBeInTheDocument();
    });

    it('another 409 on a new vote does not open the limit window but shows the error', async () => {
      server.use(
        authedUserHandler,
        watchlistHandler([]),
        http.post(`${TEST_API_V1}/events/soiree-cine/movies/m2/vote`, () =>
          apiErrorJson(409, 'wheel_locked')
        )
      );
      renderSection({
        event: limitedEvent(2),
        movies: [{ ...MOVIE, myVote: 1 }, SECOND_MOVIE],
        viewMode: 'list',
      });
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: /voter pour alien/i }));

      expect(await screen.findByText(/la roue a déjà été lancée/i)).toBeInTheDocument();
      expect(screen.getByTestId('vote-limit-dialog')).not.toHaveAttribute('open');
    });

    it('the message uses the plural when the limit exceeds one vote', () => {
      server.use(authedUserHandler, watchlistHandler([]));
      renderSection({
        event: limitedEvent(2),
        movies: [
          { ...MOVIE, myVote: 1 },
          { ...SECOND_MOVIE, myVote: 1 },
          { ...MOVIE, id: 'm3', title: 'Heat' },
        ],
      });

      expect(screen.getByRole('button', { name: /voter pour heat/i })).toBeDisabled();
      expect(
        screen.getByRole('toolbar', { name: /votes pour «\u00a0heat\u00a0»/i })
      ).toHaveAttribute('title', 'Vos 2 votes sont posés. Retirez-en un pour voter pour ce film.');
    });
  });

  it('vote failure in list view: the error appears on the row, not in the global banner, and Retry casts the vote again', async () => {
    let attempts = 0;
    server.use(
      authedUserHandler,
      watchlistHandler([]),
      http.post(`${TEST_API_V1}/events/soiree-cine/movies/m1/vote`, () => {
        attempts += 1;
        if (attempts === 1) {
          return apiErrorJson(500, 'internal_error');
        }
        return new HttpResponse(null, { status: 204 });
      })
    );

    renderSection({ viewMode: 'list' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /voter pour matrix/i }));

    const retryButton = await screen.findByRole('button', { name: /réessayer/i });
    expect(screen.getAllByRole('alert')).toHaveLength(1);

    await user.click(retryButton);
    await waitFor(() => expect(attempts).toBe(2));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /réessayer/i })).not.toBeInTheDocument()
    );
  });
});
