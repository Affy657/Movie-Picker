import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  type NavigateFunction,
} from 'react-router';
import EventDetail from '@/features/events/pages/EventDetail';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { stubHoverCapability } from '@/test-utils/matchMedia';
import { onlineManager, QueryClient } from '@tanstack/react-query';
import {
  TEST_API_V1,
  authMeGuestHandler,
  createEventDetailHandlers,
  createJoinHandler,
  createSearchAndAddHandlers,
} from '@/mocks/handlers';
import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { buildEventMovie } from '@/test-utils/eventMovie';
import { buildEventDetail } from '@/test-utils/eventDetail';
import { buildUserProfile } from '@/test-utils/userProfile';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { setStoredParticipant, getStoredParticipant } from '@/shared/utils/eventIdentityStorage';
import { JOIN_PROMPT_ANCHOR_ID } from '@/features/events/joinPrompt';
import { server, setBaseHandlers } from '@/mocks/server';

beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.setAttribute('open', '');
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close() {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
});

function LocationSearch() {
  return <output data-testid="location-search">{useLocation().search}</output>;
}

function renderEventDetail(
  initialPath: string,
  client?: QueryClient,
  state?: Record<string, unknown>
) {
  const [pathname, search] = initialPath.split('?');
  return render(
    <AppTestProviders client={client}>
      <MemoryRouter initialEntries={[{ pathname, search: search ? `?${search}` : '', state }]}>
        <Routes>
          <Route path="/e/:slug" element={<EventDetail />} />
          <Route path="/my-events" element={<div data-testid="route-my-events" />} />
          <Route path="/" element={<div data-testid="route-home" />} />
        </Routes>
        <LocationSearch />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function LocationProbe({ onSearch }: Readonly<{ onSearch: (search: string) => void }>) {
  onSearch(useLocation().search);
  return null;
}

async function openParticipantsPanel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId('participants-toggle'));
}

describe('EventDetail (MSW)', () => {
  const slug = 'soiree-msw';

  setBaseHandlers(
    authMeGuestHandler,
    ...createEventDetailHandlers({ slug, title: 'Soirée démo' }),
    createJoinHandler(slug),
    ...createSearchAndAddHandlers(slug)
  );

  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it('signed out: shows the movie night, the movies and the CTAs to join', async () => {
    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /rejoindre la soirée/i })).toBeInTheDocument();
    expect(screen.getByText('Hôte vous invite à « Soirée démo ».')).toBeInTheDocument();
    expect(await screen.findByRole('textbox', { name: 'Votre prénom' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveAttribute(
      'href',
      `/login?returnTo=${encodeURIComponent(`/e/${slug}?rejoindre=1`)}`
    );
    expect(await screen.findByRole('region', { name: /films proposés/i })).toBeInTheDocument();
  });

  it('without having joined: the movies of the shared link are readable and voting invites to join', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
        apiJson<'MovieWithScoreResponse[]'>([
          buildEventMovie({
            _id: 'm-msw-1',
            eventId: 'evt-msw',
            participantId: 'p-msw-host',
            tmdbId: 42,
            mediaType: 'movie',
            title: 'Matrix',
            year: '1999',
            posterPath: null,
            proposerPseudo: 'Hôte',
            score: 2,
            up: 2,
            down: 0,
          }),
        ])
      )
    );

    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: 'Matrix' })).toBeInTheDocument();

    const voteButton = await screen.findByRole('button', { name: /voter pour matrix/i });
    await user.click(voteButton);

    await waitFor(() =>
      expect(document.getElementById(JOIN_PROMPT_ANCHOR_ID)).toContainElement(
        document.activeElement as HTMLElement
      )
    );
    expect(
      within(document.getElementById(JOIN_PROMPT_ANCHOR_ID)!).getByRole('status')
    ).toHaveTextContent('Pour voter, rejoignez d’abord la soirée.');
  });

  it('shows "Movie night not found" even with the production retry policy', async () => {
    server.use(
      http.get(`${TEST_API_V1}/events/slug/:s`, () => apiErrorJson(404, 'event_not_found')),
      http.get(`${TEST_API_V1}/events/:s/movies`, () => apiJson<'MovieWithScoreResponse[]'>([]))
    );
    const productionLikeClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, staleTime: 1000 * 60 * 5, gcTime: 1000 * 60 * 30 } },
    });

    renderEventDetail('/e/inconnu', productionLikeClient);

    expect(
      await screen.findByText(/n'existe pas|introuvable/i, undefined, { timeout: 15000 })
    ).toBeInTheDocument();
  }, 20000);

  it('leaves the skeleton when the network is down, instead of loading forever', async () => {
    server.use(
      http.get(`${TEST_API_V1}/events/slug/:s`, () => apiErrorJson(404, 'event_not_found')),
      http.get(`${TEST_API_V1}/events/:s/movies`, () => apiJson<'MovieWithScoreResponse[]'>([]))
    );
    const productionLikeClient = new QueryClient({
      defaultOptions: { queries: { retry: 1, staleTime: 1000 * 60 * 5 } },
    });
    onlineManager.setOnline(false);
    try {
      renderEventDetail(`/e/${slug}`, productionLikeClient);

      expect(
        await screen.findByText(/connexion au serveur|vérifiez votre réseau/i, undefined, {
          timeout: 10000,
        })
      ).toBeInTheDocument();
      expect(screen.queryByLabelText(/chargement de la soirée/i)).not.toBeInTheDocument();
      expect(document.title).toBe(pageTitle('Connexion indisponible'));
    } finally {
      onlineManager.setOnline(true);
    }
  }, 15000);

  it('shows an error when the movie night is not found (404)', async () => {
    server.use(
      http.get(`${TEST_API_V1}/events/slug/:s`, () => apiErrorJson(404, 'event_not_found')),
      http.get(`${TEST_API_V1}/events/:s/movies`, () => apiJson<'MovieWithScoreResponse[]'>([]))
    );
    renderEventDetail(`/e/inconnu`);
    expect(await screen.findByText(/n'existe pas|introuvable/i)).toBeInTheDocument();
    expect(document.title).toBe(pageTitle('Soirée introuvable'));
  });

  it('shows a missing movie night like the other missing pages: heading, message, filled way home', async () => {
    server.use(
      http.get(`${TEST_API_V1}/events/slug/:s`, () => apiErrorJson(404, 'event_not_found')),
      http.get(`${TEST_API_V1}/events/:s/movies`, () => apiErrorJson(404, 'event_not_found'))
    );
    renderEventDetail('/e/inconnu');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Soirée introuvable' })
    ).toBeInTheDocument();
    expect(screen.getByText('Cette soirée n’existe pas ou a été supprimée.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à l’accueil' })).toHaveAttribute('href', '/');
  });

  it('offers to retry when the movie night cannot be loaded for now', async () => {
    let attempts = 0;
    server.use(
      http.get(`${TEST_API_V1}/events/slug/soiree-503`, () => {
        attempts += 1;
        if (attempts === 1) return apiErrorJson(503, 'internal_error');
        return apiJson<'EventDetailResponse'>(
          buildEventDetail({
            _id: 'evt-503',
            title: 'Soirée revenue',
            date: '2030-12-15',
            time: '21:00',
            slug: 'soiree-503',
            isHost: false,
            isFinished: false,
            lifecycle: 'live',
            winners: [],
            participantCount: 1,
            movieCount: 0,
            participants: [],
          })
        );
      }),
      ...createEventDetailHandlers({ slug: 'soiree-503' })
    );

    renderEventDetail('/e/soiree-503');
    await userEvent.click(await screen.findByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByRole('heading', { name: 'Soirée revenue' })).toBeInTheDocument();
  });

  it('offers no retry for a movie night that does not exist', async () => {
    server.use(
      http.get(`${TEST_API_V1}/events/slug/soiree-absente`, () =>
        apiErrorJson(404, 'event_not_found')
      ),
      http.get(`${TEST_API_V1}/events/soiree-absente/movies`, () =>
        apiJson<'MovieWithScoreResponse[]'>([])
      )
    );

    renderEventDetail('/e/soiree-absente');

    expect(await screen.findByRole('heading', { name: 'Soirée introuvable' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
  });

  it('opens a legacy host link as a guest, without sending its host token', async () => {
    const hostHeaders: Array<string | null> = [];
    server.use(
      http.get(`${TEST_API_V1}/events/slug/${slug}`, ({ request }) => {
        hostHeaders.push(request.headers.get('X-Host-Token'));
      })
    );
    renderEventDetail(`/e/${slug}?host=legacy-host-token&tab=movies`);

    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(hostHeaders.length).toBeGreaterThan(0);
    expect(hostHeaders.every((header) => header === null)).toBe(true);
    expect(screen.queryByRole('button', { name: 'Paramètres de la soirée' })).toBeNull();
  });

  it('treats a malformed slug as a missing movie night without calling the API', async () => {
    const requested: string[] = [];
    server.use(
      http.all(`${TEST_API_V1}/events/*`, ({ request }) => {
        requested.push(request.url);
        return apiErrorJson(500, 'internal_error');
      })
    );
    renderEventDetail('/e/abc%3Fx%23y');
    expect(await screen.findByText(/n'existe pas|introuvable/i)).toBeInTheDocument();
    expect(document.title).toBe(pageTitle('Soirée introuvable'));
    expect(requested).toEqual([]);
  });

  it('keeps the movie night and its movies on screen when a refresh fails, and says so', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
        apiJson<'MovieWithScoreResponse[]'>([
          buildEventMovie({
            _id: 'm-stale-1',
            eventId: 'evt-msw',
            participantId: 'p-msw-host',
            tmdbId: 42,
            mediaType: 'movie',
            title: 'Matrix',
            year: '1999',
            posterPath: null,
            proposerPseudo: 'Hôte',
            score: 2,
            up: 2,
            down: 0,
          }),
        ])
      )
    );
    const client = createTestQueryClient();
    renderEventDetail(`/e/${slug}`, client);
    expect(await screen.findByRole('heading', { name: 'Matrix' })).toBeInTheDocument();

    server.use(
      http.get(`${TEST_API_V1}/events/slug/:s`, () => apiErrorJson(503, 'internal_error')),
      http.get(`${TEST_API_V1}/events/:s/movies`, () => apiErrorJson(503, 'internal_error'))
    );
    await client.refetchQueries();

    expect(await screen.findByText(/connexion instable/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Matrix' })).toBeInTheDocument();
    expect(screen.queryByText(/impossible de charger la liste des films/i)).not.toBeInTheDocument();

    server.resetHandlers();
    await user.click(screen.getByRole('button', { name: /réessayer/i }));

    await waitFor(() => expect(screen.queryByText(/connexion instable/i)).not.toBeInTheDocument());
  });

  it('shows the missing movie night when it is deleted while being viewed', async () => {
    const client = createTestQueryClient();
    renderEventDetail(`/e/${slug}`, client);
    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();

    server.use(
      http.get(`${TEST_API_V1}/events/slug/:s`, () => apiErrorJson(404, 'event_not_found'))
    );
    await client.refetchQueries();

    expect(await screen.findByText(/n'existe pas|introuvable/i)).toBeInTheDocument();
  });

  it('shows the link and the QR code to a plain participant, and no host link', async () => {
    const user = userEvent.setup();
    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^partager$/i }));
    expect(
      await screen.findByRole('button', { name: /copier le lien/i }, { timeout: 20000 })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enregistrer le QR' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Inviter des amis' })).not.toBeInTheDocument();
    expect(screen.queryByText('Votre lien hôte (ne pas partager)')).not.toBeInTheDocument();
  });

  it('as the host, no longer shows a separate "host" link (only the public link)', async () => {
    const user = userEvent.setup();
    server.use(
      ...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }),
      http.get(`${TEST_API_V1}/events/${slug}/invitations/eligible-follows`, () =>
        apiJson<'EligibleFollowsResponse'>({ follows: [] })
      )
    );
    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(document.title).toBe(pageTitle('Soirée démo'));
    await user.click(screen.getByRole('button', { name: /^partager$/i }));
    expect(await screen.findByRole('button', { name: /copier le lien/i })).toBeInTheDocument();
    expect(screen.queryByText('Votre lien hôte (ne pas partager)')).not.toBeInTheDocument();
  });

  it('as the host arriving from the creation, warns when the options could not be saved', async () => {
    const user = userEvent.setup();
    server.use(...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }));
    renderEventDetail(`/e/${slug}`, undefined, {
      justCreated: true,
      configNotSaved: true,
    });

    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    const warning = screen.getByRole('alert');
    expect(warning).toHaveTextContent(/ses options n’ont pas été enregistrées/);
    await user.click(within(warning).getByRole('button', { name: /fermer/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('as the host, shows the theme banner and the settings panel', async () => {
    server.use(
      ...createEventDetailHandlers({
        slug,
        title: 'Soirée démo',
        theme: 'Comédie noire',
        isHost: true,
      }),
      createJoinHandler(slug),
      ...createSearchAndAddHandlers(slug)
    );
    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(screen.getByText('Thème de soirée : Comédie noire')).toBeInTheDocument();

    const settingsToggle = screen.getByRole('button', { name: 'Paramètres de la soirée' });
    expect(settingsToggle).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('dialog', { name: 'Paramètres de la soirée' })).toBeNull();

    await userEvent.setup().click(settingsToggle);
    const settings = await screen.findByRole('dialog', { name: 'Paramètres de la soirée' });
    const nameField = within(settings).getByRole('textbox', { name: 'Nom' });
    expect(nameField).toHaveValue('Soirée démo');
    await waitFor(() => expect(settings).toHaveAttribute('open'));
  });

  describe('pending movie night (host)', () => {
    function usePendingHandlers() {
      server.use(
        ...createEventDetailHandlers({
          slug,
          title: 'Soirée en suspens',
          lifecycle: 'pending',
          isHost: true,
        }),
        createJoinHandler(slug),
        ...createSearchAndAddHandlers(slug)
      );
    }

    it('keeps the banner as text and moves the ways out to the header', async () => {
      usePendingHandlers();
      renderEventDetail(`/e/${slug}`);
      const banner = await screen.findByRole('status', { name: /en suspens/i });
      expect(within(banner).queryByRole('button')).toBeNull();
      expect(screen.getByRole('button', { name: 'Gérer le tirage' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Paramètres de la soirée' })).toBeInTheDocument();
      expect(screen.queryByText('En suspens', { selector: 'span' })).not.toBeInTheDocument();
    });

    it('closing without a movie from the draw menu asks for confirmation, then posts the closing', async () => {
      const user = userEvent.setup();
      usePendingHandlers();
      let closed = 0;
      server.use(
        http.post(`${TEST_API_V1}/events/${slug}/close`, () => {
          closed += 1;
          return apiJson<'CloseEventResponse'>({
            _id: 'evt-msw',
            title: 'Soirée démo',
            date: '2030-12-15',
            time: '21:00',
            slug,
            config: null,
            closedAt: '2030-12-15T23:00:00Z',
            winnerMovieIds: [],
            createdAt: '2030-12-01T00:00:00Z',
            updatedAt: '2030-12-15T23:00:00Z',
            message: 'closed',
          });
        })
      );
      renderEventDetail(`/e/${slug}`);
      await user.click(await screen.findByRole('button', { name: 'Gérer le tirage' }));
      await user.click(screen.getByRole('menuitem', { name: 'Clôturer sans film' }));
      const dialog = await screen.findByRole('dialog', { name: /clôturer sans choisir de film/i });
      expect(closed).toBe(0);
      await user.click(within(dialog).getByRole('button', { name: /clôturer sans film/i }));
      await waitFor(() => expect(closed).toBe(1));
    });

    it('reschedules from the settings cog', async () => {
      const user = userEvent.setup();
      usePendingHandlers();
      renderEventDetail(`/e/${slug}`);
      await user.click(await screen.findByRole('button', { name: 'Paramètres de la soirée' }));
      const settings = await screen.findByRole('dialog', { name: 'Paramètres de la soirée' });
      expect(
        within(settings).getByRole('button', { name: /^date et heure( \(heure de paris\))? \S/i })
      ).toBeEnabled();
    });
  });

  describe('pending movie night with one film drawn out of two (host)', () => {
    function lastNight(): string {
      const day = new Date();
      day.setDate(day.getDate() - 1);
      return [
        day.getFullYear(),
        String(day.getMonth() + 1).padStart(2, '0'),
        String(day.getDate()).padStart(2, '0'),
      ].join('-');
    }

    function proposed(id: string, title: string, tmdbId: number) {
      return buildEventMovie({
        _id: id,
        eventId: 'evt-msw',
        participantId: 'p-msw-host',
        tmdbId,
        mediaType: 'movie',
        title,
        year: '1999',
        posterPath: null,
        proposerPseudo: 'Hôte',
        score: 0,
        up: 0,
        down: 0,
        ratings: [],
      });
    }

    function servePartlyDrawnNight() {
      server.use(
        http.get(`${TEST_API_V1}/events/slug/${slug}`, () =>
          apiJson<'EventDetailResponse'>(
            buildEventDetail({
              _id: 'evt-msw',
              title: 'Soirée à deux films',
              date: lastNight(),
              time: '21:00',
              slug,
              isHost: true,
              isFinished: false,
              lifecycle: 'pending',
              winners: [
                { movieId: 'm-win', pickMethod: 'wheel', pickedAt: '2026-01-01T20:00:00Z' },
              ],
              participantCount: 1,
              movieCount: 2,
              participants: [{ _id: 'p-msw-host', pseudo: 'Hôte', isCreator: true }],
              config: {
                theme: null,
                maxProposalsPerParticipant: null,
                maxParticipants: null,
                wheelMode: 'strictRandom',
                winnerCount: 2,
              },
            })
          )
        ),
        http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
          apiJson<'MovieWithScoreResponse[]'>([
            proposed('m-win', 'Matrix', 42),
            proposed('m-next', 'Alien', 43),
          ])
        ),
        http.put(
          `${TEST_API_V1}/events/${slug}/presence`,
          () => new HttpResponse(null, { status: 204 })
        ),
        http.get(`${TEST_API_V1}/events/${slug}/invitations/eligible-follows`, () =>
          apiJson<'EligibleFollowsResponse'>({ follows: [] })
        )
      );
    }

    it('shows the drawn film and the next draw, without the notice of a night with no film', async () => {
      const user = userEvent.setup();
      servePartlyDrawnNight();
      renderEventDetail(`/e/${slug}`);

      const stage = await screen.findByRole('region', { name: 'Le film de la soirée' });
      expect(within(stage).getAllByText('Matrix').length).toBeGreaterThan(0);
      expect(screen.getByRole('button', { name: /tirer un film de plus/i })).toBeEnabled();
      expect(screen.queryByRole('status', { name: /en suspens/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/aucun film n'a été choisi/i)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Gérer le tirage' }));
      expect(
        screen.queryByRole('menuitem', { name: 'Clôturer sans film' })
      ).not.toBeInTheDocument();
    });

    it('finishes the night with the film already drawn once the host confirms', async () => {
      const user = userEvent.setup();
      servePartlyDrawnNight();
      let closed = 0;
      server.use(
        http.post(`${TEST_API_V1}/events/${slug}/close`, () => {
          closed += 1;
          return apiJson<'CloseEventResponse'>({
            _id: 'evt-msw',
            title: 'Soirée démo',
            date: '2030-12-15',
            time: '21:00',
            slug,
            config: null,
            closedAt: '2030-12-15T23:00:00Z',
            winnerMovieIds: [],
            createdAt: '2030-12-01T00:00:00Z',
            updatedAt: '2030-12-15T23:00:00Z',
            message: 'closed',
          });
        })
      );
      renderEventDetail(`/e/${slug}`);

      await user.click(await screen.findByRole('button', { name: 'Gérer le tirage' }));
      await user.click(screen.getByRole('menuitem', { name: 'Terminer la soirée' }));
      const dialog = await screen.findByRole('dialog', { name: /^terminer la soirée/i });
      expect(within(dialog).getByText(/films déjà tirés/i)).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Terminer la soirée' })).toHaveFocus();
      expect(closed).toBe(0);
      await user.click(within(dialog).getByRole('button', { name: 'Terminer la soirée' }));

      await waitFor(() => expect(closed).toBe(1));
    });
  });

  it('shows the movies error and Retry when loading the movies fails', async () => {
    server.use(
      http.get(`${TEST_API_V1}/events/:slug/movies`, () => apiErrorJson(503, 'internal_error'))
    );
    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /réessayer/i })).toBeInTheDocument();
    expect(screen.getByText(/erreur interne/i)).toBeInTheDocument();
  });

  it('tells an account the host removed that it is out, instead of offering to join again', async () => {
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u1',
            displayName: 'Bob',
            emailMasked: 'b***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
          })
        )
      ),
      ...createEventDetailHandlers({ slug, title: 'Soirée démo', viewerRemoved: true })
    );
    renderEventDetail(`/e/${slug}`);

    expect(await screen.findByText('Participation retirée')).toBeInTheDocument();
    expect(
      screen.getByText('L’hôte a retiré votre participation à cette soirée.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /rejoindre/i })).not.toBeInTheDocument();
  });

  it('after joining, shows the Movies section and allows proposing a movie', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u1',
            displayName: 'Bob',
            emailMasked: 'b***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
          })
        )
      )
    );
    renderEventDetail(`/e/${slug}`);
    expect(await screen.findByRole('heading', { name: /rejoindre/i })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: /rejoindre/i }));

    const emptyState = await screen.findByText('Aucun film proposé');
    await user.click(
      within(emptyState.parentElement as HTMLElement).getByRole('button', {
        name: /proposer un film/i,
      })
    );
    expect(screen.queryByRole('button', { name: /proposer un film/i })).not.toBeInTheDocument();
    const dialog = await screen.findByRole('dialog', { name: 'Proposer un film' });
    await user.type(within(dialog).getByRole('searchbox', { name: 'Chercher un film' }), 'Test');
    await user.click(within(dialog).getByRole('button', { name: /^rechercher$/i }));
    expect(await within(dialog).findByText(/film test/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^proposer «\u00a0/i }));
    expect(
      await within(dialog).findByText('« Film Test » est proposé à la soirée.')
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Vous avez proposé 1 film')).toBeInTheDocument();
  });

  it('as the host, takes a pitch note down after confirming, without any host token', async () => {
    const user = userEvent.setup();
    const hostHeaders: Array<string | null> = [];
    server.use(
      http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
        apiJson<'MovieWithScoreResponse[]'>([
          buildEventMovie({
            _id: '507f1f77bcf86cd799439011',
            eventId: 'evt-msw',
            participantId: 'p-msw-bob',
            tmdbId: 1,
            title: 'Inception',
            year: '2010',
            posterPath: null,
            proposerPseudo: 'Bob',
            score: 0,
            up: 0,
            down: 0,
            pitchNote: 'Un casse dans les rêves',
          }),
        ])
      ),
      http.delete(
        `${TEST_API_V1}/events/${slug}/movies/507f1f77bcf86cd799439011/note`,
        ({ request }) => {
          hostHeaders.push(request.headers.get('X-Host-Token'));
          return new HttpResponse(null, { status: 204 });
        }
      ),
      ...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true })
    );

    stubHoverCapability();
    renderEventDetail(`/e/${slug}`);
    await user.click(await screen.findByRole('button', { name: /plus d’actions/i }));
    await user.click(screen.getByRole('menuitem', { name: 'Supprimer la note sur Inception' }));
    await user.click(
      within(await screen.findByTestId('confirm-dialog')).getByRole('button', {
        name: 'Supprimer',
      })
    );

    await waitFor(() => expect(hostHeaders).toEqual([null]));
  });

  it('opens the proposal window straight away when arriving from the creation', async () => {
    setStoredParticipant(slug, 'p-msw-host', 'Hôte');
    server.use(...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }));
    renderEventDetail(`/e/${slug}`, undefined, { openPropose: true });

    expect(await screen.findByRole('dialog', { name: 'Proposer un film' })).toBeInTheDocument();
  });

  it('opens the invitation window straight away when arriving from Inviter on the home page', async () => {
    setStoredParticipant(slug, 'p-msw-host', 'Hôte');
    server.use(
      ...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }),
      http.get(`${TEST_API_V1}/events/${slug}/invitations/eligible-follows`, () =>
        apiJson<'EligibleFollowsResponse'>({ follows: [] })
      )
    );
    renderEventDetail(`/e/${slug}`, undefined, { openInvite: true });

    expect(await screen.findByRole('dialog', { name: 'Partager la soirée' })).toBeInTheDocument();
  });

  it('plays the arrival from the creation once: coming back to the night replays nothing', async () => {
    setStoredParticipant(slug, 'p-msw-host', 'Hôte');
    server.use(...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }));
    let navigateTo: NavigateFunction = () => undefined;
    function Navigator() {
      navigateTo = useNavigate();
      return <output data-testid="location-state">{JSON.stringify(useLocation().state)}</output>;
    }
    render(
      <AppTestProviders>
        <MemoryRouter
          initialEntries={[
            {
              pathname: `/e/${slug}`,
              state: { openPropose: true, configNotSaved: true, justCreated: true },
            },
          ]}
        >
          <Routes>
            <Route path="/e/:slug" element={<EventDetail />} />
            <Route path="/film" element={<div data-testid="route-film" />} />
          </Routes>
          <Navigator />
        </MemoryRouter>
      </AppTestProviders>
    );

    expect(await screen.findByRole('dialog', { name: 'Proposer un film' })).toBeInTheDocument();
    expect(screen.getByText(/ses options n’ont pas été enregistrées/)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('location-state')).toHaveTextContent('{"justCreated":true}')
    );

    act(() => navigateTo('/film'));
    await screen.findByTestId('route-film');
    act(() => navigateTo(-1));

    expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Proposer un film' })).not.toBeInTheDocument();
    expect(screen.queryByText(/ses options n’ont pas été enregistrées/)).not.toBeInTheDocument();
  });

  describe('participant removal flow (host)', () => {
    function setupHostJoined() {
      setStoredParticipant(slug, 'p-msw-host', 'Hôte');
      server.use(...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }));
    }

    it('confirming the modal: DELETE called and the outcome announced inside the participants window', async () => {
      const user = userEvent.setup();
      setupHostJoined();
      let deleteCalled = false;
      let deleteUrl = '';
      let deleteHostToken: string | null = null;
      server.use(
        http.delete(`${TEST_API_V1}/events/${slug}/participants/:pid`, ({ request, params }) => {
          deleteCalled = true;
          deleteUrl = request.url;
          deleteHostToken = request.headers.get('X-Host-Token');
          return apiJson<'RemoveParticipantResponse'>({
            participantId: String(params.pid),
            eventId: 'evt-msw',
            removedMovies: 0,
            message: 'Participant retiré.',
          });
        })
      );

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();

      await openParticipantsPanel(user);
      const removeButton = await screen.findByTestId('remove-participant-p-msw-alice');
      await user.click(removeButton);

      const dialog = await screen.findByTestId('confirm-dialog');
      expect(dialog).toHaveAttribute('open');
      await user.click(screen.getByTestId('confirm-dialog-confirm'));

      await waitFor(() => expect(deleteCalled).toBe(true));
      expect(deleteUrl).toContain('/participants/p-msw-alice');
      expect(deleteHostToken).toBeNull();

      const participantsWindow = screen.getByRole('dialog', { name: 'Participants' });
      await waitFor(() =>
        expect(within(participantsWindow).getByRole('status')).toHaveTextContent(
          'Alice a été retiré(e) de la soirée.'
        )
      );
      expect(participantsWindow).toContainElement(
        screen.getByTestId('participants-action-success')
      );
    });

    it('lets a removed person back in from the participants window, without a host token, and says so inside the window', async () => {
      const user = userEvent.setup();
      setupHostJoined();
      const removedPeople = [
        {
          id: 'u-lea',
          displayName: 'Léa',
          avatarId: '',
          avatarFrame: null,
          handle: null,
          accentColor: 'default' as const,
        },
      ];
      let letBackInUrl = '';
      let letBackInHostToken: string | null = null;
      server.use(
        ...createEventDetailHandlers({ slug, title: 'Soirée démo', removedPeople, isHost: true }),
        http.delete(`${TEST_API_V1}/events/${slug}/removed-people/:userId`, ({ request }) => {
          letBackInUrl = request.url;
          letBackInHostToken = request.headers.get('X-Host-Token');
          removedPeople.length = 0;
          return new HttpResponse(null, { status: 204 });
        })
      );

      renderEventDetail(`/e/${slug}`);
      await openParticipantsPanel(user);
      const removed = await screen.findByRole('list', { name: 'Retirés de la soirée' });
      await user.click(within(removed).getByRole('button', { name: 'Laisser revenir Léa' }));

      await waitFor(() =>
        expect(screen.queryByRole('list', { name: 'Retirés de la soirée' })).toBeNull()
      );
      expect(letBackInUrl).toContain(`/events/${slug}/removed-people/u-lea`);
      expect(letBackInHostToken).toBeNull();
      const dialog = screen.getByRole('dialog', { name: 'Participants' });
      expect(within(dialog).getByRole('heading', { name: 'Retirés de la soirée' })).toHaveFocus();
      expect(within(dialog).getByRole('status')).toHaveTextContent(
        'Léa peut de nouveau rejoindre la soirée.'
      );
      expect(dialog).toContainElement(screen.getByTestId('participants-action-success'));
    });

    it('says so when the API refuses to let a removed person back in', async () => {
      const user = userEvent.setup();
      setupHostJoined();
      server.use(
        ...createEventDetailHandlers({
          slug,
          title: 'Soirée démo',
          isHost: true,
          removedPeople: [
            {
              id: 'u-lea',
              displayName: 'Léa',
              avatarId: '',
              avatarFrame: null,
              handle: null,
              accentColor: 'default',
            },
          ],
        }),
        http.delete(`${TEST_API_V1}/events/${slug}/removed-people/:userId`, () =>
          apiErrorJson(409, 'event_finished')
        )
      );

      renderEventDetail(`/e/${slug}`);
      await openParticipantsPanel(user);
      await user.click(await screen.findByRole('button', { name: 'Laisser revenir Léa' }));

      expect(await screen.findByText('Soirée terminée. Lecture seule.')).toBeInTheDocument();
    });

    it('cancelling the modal: no DELETE sent', async () => {
      const user = userEvent.setup();
      setupHostJoined();
      let deleteCalled = false;
      server.use(
        http.delete(`${TEST_API_V1}/events/${slug}/participants/:pid`, () => {
          deleteCalled = true;
          return apiJson<'RemoveParticipantResponse'>({
            participantId: 'p-msw-alice',
            eventId: 'evt-msw',
            removedMovies: 0,
            message: '',
          });
        })
      );

      renderEventDetail(`/e/${slug}`);
      await openParticipantsPanel(user);
      const removeButton = await screen.findByTestId('remove-participant-p-msw-alice');
      await user.click(removeButton);

      await screen.findByTestId('confirm-dialog');
      await user.click(screen.getByTestId('confirm-dialog-cancel'));

      expect(deleteCalled).toBe(false);
    });

    it('API returns 409 (wheel spun): error message shown', async () => {
      const user = userEvent.setup();
      setupHostJoined();
      server.use(
        http.delete(`${TEST_API_V1}/events/${slug}/participants/:pid`, () =>
          apiErrorJson(409, 'participants_locked_wheel')
        )
      );

      renderEventDetail(`/e/${slug}`);
      await openParticipantsPanel(user);
      const removeButton = await screen.findByTestId('remove-participant-p-msw-alice');
      await user.click(removeButton);
      await user.click(screen.getByTestId('confirm-dialog-confirm'));

      expect(await screen.findByText(/déjà été lancée/i)).toBeInTheDocument();
    });
  });

  describe('arriving from the next-day rating reminder', () => {
    const myPid = 'p-msw-alice';

    function serveFinishedNightWithWinner(
      ratedByMe: boolean,
      asParticipant = true,
      date = '2026-09-19',
      {
        signedIn = asParticipant,
        lifecycle = 'finished',
        ratingPromptDue = false,
      }: { signedIn?: boolean; lifecycle?: 'finished' | 'live'; ratingPromptDue?: boolean } = {}
    ) {
      if (signedIn) {
        server.use(
          http.get(`${TEST_API_V1}/auth/me`, () =>
            apiJson<'UserProfileResponse'>(
              buildUserProfile({
                userId: 'u-alice',
                displayName: 'Alice',
                emailMasked: 'a***@test.local',
                uiTheme: 'system',
                accentColor: 'default',
              })
            )
          )
        );
      }
      server.use(
        http.get(`${TEST_API_V1}/events/slug/${slug}`, () =>
          apiJson<'EventDetailResponse'>(
            buildEventDetail({
              _id: 'evt-msw',
              title: 'Soirée démo',
              date,
              time: '21:00',
              slug,
              isHost: false,
              isFinished: lifecycle === 'finished',
              lifecycle,
              ratingPromptDue,
              winners: [
                { movieId: 'm-win', pickMethod: 'wheel', pickedAt: '2026-09-19T20:00:00Z' },
              ],
              participantCount: 2,
              movieCount: 1,
              myParticipant: asParticipant ? { _id: myPid, pseudo: 'Alice' } : null,
              participants: [
                { _id: 'p-msw-host', pseudo: 'Hôte', isCreator: true },
                { _id: myPid, pseudo: 'Alice' },
              ],
              config: {
                theme: null,
                maxProposalsPerParticipant: null,
                maxParticipants: null,
                wheelMode: 'strictRandom',
                winnerCount: 1,
              },
            })
          )
        ),
        http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
          apiJson<'MovieWithScoreResponse[]'>([
            buildEventMovie({
              _id: 'm-win',
              eventId: 'evt-msw',
              participantId: 'p-msw-host',
              tmdbId: 42,
              mediaType: 'movie',
              title: 'Matrix',
              year: '1999',
              posterPath: null,
              proposerPseudo: 'Hôte',
              score: 2,
              up: 2,
              down: 0,
              ratings: ratedByMe
                ? [{ participantId: myPid, value: 8, updatedAt: '2026-09-20T08:00:00Z' }]
                : [],
            }),
          ])
        )
      );
    }

    it('opens the rating of the watched movie and drops the parameter from the URL', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false);
      let search = '';
      render(
        <AppTestProviders>
          <MemoryRouter initialEntries={[`/e/${slug}?rate`]}>
            <Routes>
              <Route
                path="/e/:slug"
                element={
                  <>
                    <EventDetail />
                    <LocationProbe onSearch={(value) => (search = value)} />
                  </>
                }
              />
            </Routes>
          </MemoryRouter>
        </AppTestProviders>
      );

      const dialog = await screen.findByRole('dialog', { name: 'Noter ce film' });
      expect(within(dialog).getByText('Matrix')).toBeInTheDocument();
      await waitFor(() => expect(search).toBe(''));
    });

    it('opens nothing when every watched movie already carries my rating', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(true);

      renderEventDetail(`/e/${slug}?rate`);

      expect(await screen.findByRole('button', { name: 'Modifier ma note' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    function yesterday(): string {
      const day = new Date();
      day.setDate(day.getDate() - 1);
      return [
        day.getFullYear(),
        String(day.getMonth() + 1).padStart(2, '0'),
        String(day.getDate()).padStart(2, '0'),
      ].join('-');
    }

    function recordRatingPrompts(): string[] {
      const calls: string[] = [];
      server.use(
        http.put(`${TEST_API_V1}/events/${slug}/rating-prompt`, ({ request }) => {
          calls.push(request.url);
          return new HttpResponse(null, { status: 204 });
        })
      );
      return calls;
    }

    it('opens the rating by itself when a participant comes back after the night', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { ratingPromptDue: true });
      recordRatingPrompts();

      renderEventDetail(`/e/${slug}`);

      const dialog = await screen.findByRole('dialog', { name: 'Noter ce film' });
      expect(within(dialog).getByText('Matrix')).toBeInTheDocument();
    });

    it('tells the server it has asked, so no other device asks again', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { ratingPromptDue: true });
      const prompts = recordRatingPrompts();

      renderEventDetail(`/e/${slug}`);

      await screen.findByRole('dialog', { name: 'Noter ce film' });
      await waitFor(() => expect(prompts).toHaveLength(1));
    });

    it('keeps the rating closed when the participant leaves the night and comes back', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { ratingPromptDue: true });
      const prompts = recordRatingPrompts();
      const client = createTestQueryClient();
      client.setDefaultOptions({
        queries: { ...client.getDefaultOptions().queries, staleTime: 5 * 60 * 1000 },
      });
      let navigateTo: NavigateFunction = () => undefined;
      function Navigator() {
        navigateTo = useNavigate();
        return null;
      }
      render(
        <AppTestProviders client={client}>
          <MemoryRouter initialEntries={[`/e/${slug}`]}>
            <Routes>
              <Route path="/e/:slug" element={<EventDetail />} />
              <Route path="/film" element={<div data-testid="route-film" />} />
            </Routes>
            <Navigator />
          </MemoryRouter>
        </AppTestProviders>
      );

      const dialog = await screen.findByRole('dialog', { name: 'Noter ce film' });
      await waitFor(() => expect(prompts).toHaveLength(1));
      serveFinishedNightWithWinner(false, true, yesterday(), { ratingPromptDue: false });
      await user.click(within(dialog).getByRole('button', { name: 'Fermer' }));
      act(() => navigateTo('/film'));
      await screen.findByTestId('route-film');
      act(() => navigateTo(-1));

      expect(
        await screen.findByRole('button', { name: 'Donner la première note' })
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Noter ce film' })).not.toBeInTheDocument();
      expect(prompts).toHaveLength(1);
    });

    it('opens nothing by itself once the server says the participant was already asked', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { ratingPromptDue: false });

      renderEventDetail(`/e/${slug}`);

      expect(
        await screen.findByRole('button', { name: 'Donner la première note' })
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('lets a participant rate while the night is underway, without opening it by itself', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { lifecycle: 'live' });

      renderEventDetail(`/e/${slug}`);

      expect(
        await screen.findByRole('button', { name: 'Donner la première note' })
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('asks a participant who is signed out to sign in before rating', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { signedIn: false });

      renderEventDetail(`/e/${slug}`);

      const signIn = await screen.findByRole('link', { name: 'Se connecter pour noter' });
      expect(signIn).toHaveAttribute(
        'href',
        `/login?returnTo=${encodeURIComponent(`/e/${slug}?rate=m-win`)}`
      );
      expect(
        screen.queryByRole('button', { name: 'Donner la première note' })
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('invites a signed-out visitor who was not at the night to host their own first', async () => {
      serveFinishedNightWithWinner(false, false, yesterday(), { signedIn: false });

      renderEventDetail(`/e/${slug}`);

      const hostYourOwn = await screen.findByRole('link', { name: 'Organisez la vôtre' });
      expect(hostYourOwn).toHaveAttribute(
        'href',
        `/register?returnTo=${encodeURIComponent('/new?from=event')}`
      );
      const signIn = screen.getByRole('link', { name: 'Se connecter pour noter' });
      expect(
        hostYourOwn.compareDocumentPosition(signIn) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it('invites a member who was not at the night to host their own', async () => {
      serveFinishedNightWithWinner(false, false, yesterday(), { signedIn: true });

      renderEventDetail(`/e/${slug}`);

      expect(await screen.findByRole('link', { name: 'Organisez la vôtre' })).toHaveAttribute(
        'href',
        '/new'
      );
      expect(screen.queryByRole('link', { name: 'Se connecter pour noter' })).toBeNull();
    });

    it('leaves hosting out for a participant who only has to sign in to rate', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false, true, yesterday(), { signedIn: false });

      renderEventDetail(`/e/${slug}`);

      await screen.findByRole('link', { name: 'Se connecter pour noter' });
      expect(screen.queryByRole('link', { name: 'Organisez la vôtre' })).toBeNull();
    });

    it('leaves the rating closed once the catch-up window of the night is over', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveFinishedNightWithWinner(false);

      renderEventDetail(`/e/${slug}`);

      expect(
        await screen.findByRole('button', { name: 'Donner la première note' })
      ).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('opens nothing for a visitor who follows the link', async () => {
      serveFinishedNightWithWinner(false, false);

      renderEventDetail(`/e/${slug}?rate`);

      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
      expect((await screen.findAllByText('Matrix')).length).toBeGreaterThan(0);
      expect(
        screen.queryByRole('button', { name: 'Donner la première note' })
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('the recap of the night', () => {
    const shownOrigin = () => globalThis.location.origin.replace(/^https?:\/\//, '');
    const myPid = 'p-msw-alice';
    const recapSlug = 'recap-msw-1';

    function serveNightWithWinner(isFinished: boolean, withWinner = true) {
      server.use(
        http.get(`${TEST_API_V1}/events/slug/${slug}`, () =>
          apiJson<'EventDetailResponse'>(
            buildEventDetail({
              _id: 'evt-msw',
              title: 'Soirée démo',
              date: '2026-09-19',
              time: '21:00',
              slug,
              recapSlug,
              isHost: false,
              isFinished,
              lifecycle: isFinished ? 'finished' : 'live',
              winners: withWinner
                ? [{ movieId: 'm-win', pickMethod: 'wheel', pickedAt: '2026-09-19T20:00:00Z' }]
                : [],
              participantCount: 2,
              movieCount: 1,
              myParticipant: { _id: myPid, pseudo: 'Alice' },
              participants: [
                { _id: 'p-msw-host', pseudo: 'Hôte', isCreator: true },
                { _id: myPid, pseudo: 'Alice' },
              ],
              config: {
                theme: null,
                maxProposalsPerParticipant: null,
                maxParticipants: null,
                wheelMode: 'strictRandom',
                winnerCount: 1,
              },
            })
          )
        ),
        http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
          apiJson<'MovieWithScoreResponse[]'>([
            buildEventMovie({
              _id: 'm-win',
              eventId: 'evt-msw',
              participantId: 'p-msw-host',
              tmdbId: 42,
              mediaType: 'movie',
              title: 'Matrix',
              year: '1999',
              posterPath: null,
              proposerPseudo: 'Hôte',
              score: 2,
              up: 2,
              down: 0,
              ratings: [{ participantId: myPid, value: 8, updatedAt: '2026-09-20T08:00:00Z' }],
            }),
          ])
        )
      );
    }

    it('links the chosen movie card to the recap and shares the recap once the night is over', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveNightWithWinner(true);
      renderEventDetail(`/e/${slug}`);

      const card = await screen.findByRole('region', { name: 'Le film de la soirée' });
      expect(within(card).getByRole('link', { name: 'Voir le récap' })).toHaveAttribute(
        'href',
        `/r/${recapSlug}`
      );

      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

      const dialog = await screen.findByRole('dialog', { name: 'Partager le récap' });
      expect(within(dialog).getByText(`${shownOrigin()}/r/${recapSlug}`)).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Story' })).toBeInTheDocument();
    });

    it('keeps the invitation to share and leaves the recap link out while the night is not over', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveNightWithWinner(false);
      renderEventDetail(`/e/${slug}`);

      const card = await screen.findByRole('region', { name: 'Ce soir, vous regardez' });
      expect(within(card).queryByRole('link', { name: 'Voir le récap' })).toBeNull();

      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

      expect(
        await screen.findByRole('heading', { name: 'Partager la soirée' })
      ).toBeInTheDocument();
      expect(screen.getByText(`${shownOrigin()}/e/${slug}`)).toBeInTheDocument();
    });

    it('shares the recap of a finished night even while its movies have not arrived', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveNightWithWinner(true);
      server.use(http.get(`${TEST_API_V1}/events/${slug}/movies`, () => new Promise(() => {})));
      renderEventDetail(`/e/${slug}`);

      await screen.findByRole('heading', { name: 'Soirée démo' });
      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

      const dialog = await screen.findByRole('dialog', { name: 'Partager le récap' });
      expect(within(dialog).getByText(`${shownOrigin()}/r/${recapSlug}`)).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: 'Story' })).not.toBeInTheDocument();
    });

    it('offers the story of the night beside its link', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveNightWithWinner(true);
      renderEventDetail(`/e/${slug}`);

      await screen.findByRole('region', { name: 'Le film de la soirée' });
      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

      const dialog = await screen.findByRole('dialog', { name: 'Partager le récap' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Story' }));

      const story = screen.getByRole('dialog', { name: 'Story' });
      expect(within(story).getByRole('radio', { name: 'Le film' })).toBeChecked();
      expect(within(story).getByRole('radio', { name: 'Les notes' })).toBeInTheDocument();
    });

    it('has no story to offer while the movies of the night have not arrived', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveNightWithWinner(true);
      server.use(http.get(`${TEST_API_V1}/events/${slug}/movies`, () => new Promise(() => {})));
      renderEventDetail(`/e/${slug}`);

      await screen.findByRole('heading', { name: 'Soirée démo' });
      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

      const dialog = await screen.findByRole('dialog', { name: 'Partager le récap' });
      expect(within(dialog).queryByRole('button', { name: 'Story' })).not.toBeInTheDocument();
    });

    it('offers no recap link and keeps the invitation when no movie was chosen', async () => {
      setStoredParticipant(slug, myPid, 'Alice');
      serveNightWithWinner(true, false);
      renderEventDetail(`/e/${slug}`);

      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Voir le récap' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

      expect(
        await screen.findByRole('heading', { name: 'Partager la soirée' })
      ).toBeInTheDocument();
    });
  });

  describe('flux quitter (participant)', () => {
    it('the creator does not see the "Leave" button (hidden in the UI)', async () => {
      const user = userEvent.setup();
      const myPid = 'p-msw-host';
      setStoredParticipant(slug, myPid, 'Hôte');
      server.use(
        http.get(`${TEST_API_V1}/events/slug/${slug}`, () =>
          apiJson<'EventDetailResponse'>(
            buildEventDetail({
              _id: 'evt-msw',
              title: 'Soirée démo',
              date: '2030-12-15',
              time: '21:00',
              slug,
              isHost: true,
              isFinished: false,
              participantCount: 2,
              movieCount: 0,
              myParticipant: { _id: myPid, pseudo: 'Hôte' },
              participants: [
                { _id: myPid, pseudo: 'Hôte', isCreator: true },
                { _id: 'p-msw-alice', pseudo: 'Alice' },
              ],
              config: {
                theme: null,
                maxProposalsPerParticipant: null,
                maxParticipants: null,
                wheelMode: 'strictRandom',
              },
            })
          )
        )
      );

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
      await openParticipantsPanel(user);

      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByTestId('leave-event-button')).not.toBeInTheDocument();
    });

    it('signed-in user: confirmation, DELETE called and navigation to /my-events', async () => {
      const user = userEvent.setup();
      const myPid = 'p-msw-self';
      setStoredParticipant(slug, myPid, 'Moi');

      let deleteCalled = false;
      let deleteUrl = '';
      server.use(
        http.get(`${TEST_API_V1}/auth/me`, () =>
          apiJson<'UserProfileResponse'>(
            buildUserProfile({ userId: 'user-1', email: 'me@example.com', displayName: 'Moi' })
          )
        ),
        http.get(`${TEST_API_V1}/events/slug/${slug}`, () =>
          apiJson<'EventDetailResponse'>(
            buildEventDetail({
              _id: 'evt-msw',
              title: 'Soirée démo',
              date: '2030-12-15',
              time: '21:00',
              slug,
              isHost: false,
              isFinished: false,
              participantCount: 4,
              movieCount: 0,
              myParticipant: { _id: myPid, pseudo: 'Moi' },
              participants: [
                { _id: 'p-msw-alice', pseudo: 'Alice' },
                { _id: 'p-msw-bob', pseudo: 'Bob' },
                { _id: myPid, pseudo: 'Moi' },
              ],
              config: {
                theme: null,
                maxProposalsPerParticipant: null,
                maxParticipants: null,
                wheelMode: 'strictRandom',
              },
            })
          )
        ),
        http.delete(`${TEST_API_V1}/events/${slug}/participants/:pid`, ({ request, params }) => {
          deleteCalled = true;
          deleteUrl = request.url;
          return apiJson<'RemoveParticipantResponse'>({
            participantId: String(params.pid),
            eventId: 'evt-msw',
            removedMovies: 0,
            message: 'Participant retiré.',
          });
        })
      );

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();

      await openParticipantsPanel(user);
      const leaveButton = await screen.findByTestId('leave-event-button');
      await user.click(leaveButton);
      await user.click(screen.getByTestId('confirm-dialog-confirm'));

      await waitFor(() => expect(deleteCalled).toBe(true));
      expect(deleteUrl).toContain(`/participants/${myPid}`);
      await waitFor(() => expect(getStoredParticipant(slug)).toBeNull());
      expect(await screen.findByTestId('route-my-events')).toBeInTheDocument();
    });
  });

  describe('after a draw on a movie night still open', () => {
    function drawnEventHandler(isHost: boolean, myParticipantId: string) {
      return http.get(`${TEST_API_V1}/events/slug/${slug}`, () =>
        apiJson<'EventDetailResponse'>(
          buildEventDetail({
            _id: 'evt-msw',
            title: 'Soirée démo',
            date: '2030-12-15',
            time: '21:00',
            slug,
            isHost,
            isFinished: false,
            lifecycle: 'live',
            winners: [
              { movieId: 'm-msw-1', pickMethod: 'manual', pickedAt: '2020-01-01T00:00:00Z' },
            ],
            participantCount: 3,
            movieCount: 1,
            myParticipant: { _id: myParticipantId, pseudo: 'Moi' },
            participants: [
              { _id: 'p-msw-host', pseudo: 'Hôte', isCreator: true },
              { _id: 'p-msw-alice', pseudo: 'Alice' },
              { _id: 'p-msw-bob', pseudo: 'Bob' },
            ],
            config: {
              theme: null,
              maxProposalsPerParticipant: null,
              maxParticipants: null,
              wheelMode: 'strictRandom',
              winnerCount: 1,
            },
          })
        )
      );
    }

    const drawnMoviesHandler = http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
      apiJson<'MovieWithScoreResponse[]'>([
        buildEventMovie({
          _id: 'm-msw-1',
          eventId: 'evt-msw',
          participantId: 'p-msw-host',
          tmdbId: 42,
          mediaType: 'movie',
          title: 'Matrix',
          year: '1999',
          posterPath: null,
          proposerPseudo: 'Hôte',
          score: 2,
          up: 2,
          down: 0,
        }),
      ])
    );

    it('puts the night and its actions above the chosen movie, none of them inside its card', async () => {
      setStoredParticipant(slug, 'p-msw-host', 'Hôte');
      server.use(
        drawnEventHandler(true, 'p-msw-host'),
        drawnMoviesHandler,
        http.get(`${TEST_API_V1}/events/${slug}/invitations/eligible-follows`, () =>
          apiJson<'EligibleFollowsResponse'>({ follows: [] })
        )
      );

      renderEventDetail(`/e/${slug}`);

      const nightTitle = await screen.findByRole('heading', { level: 1, name: 'Soirée démo' });
      const movieTitle = await screen.findByRole('heading', { level: 2, name: 'Matrix' });
      const card = movieTitle.closest('section') as HTMLElement;
      expect(
        nightTitle.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Accueil' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Partager' })).toBeInTheDocument();
      expect(within(card).queryByRole('link', { name: 'Accueil' })).not.toBeInTheDocument();
      expect(within(card).queryByRole('button', { name: 'Partager' })).not.toBeInTheDocument();
    });

    it('the host is offered no participant removal the API would refuse', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, 'p-msw-host', 'Hôte');
      server.use(
        drawnEventHandler(true, 'p-msw-host'),
        drawnMoviesHandler,
        http.get(`${TEST_API_V1}/events/${slug}/invitations/eligible-follows`, () =>
          apiJson<'EligibleFollowsResponse'>({ follows: [] })
        )
      );

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
      await openParticipantsPanel(user);

      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByTestId('remove-participant-p-msw-alice')).not.toBeInTheDocument();
    });

    it('a participant is offered no leave the API would refuse', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, 'p-msw-bob', 'Bob');
      server.use(drawnEventHandler(false, 'p-msw-bob'), drawnMoviesHandler);

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();
      await openParticipantsPanel(user);

      expect(screen.getByText('Alice')).toBeInTheDocument();
      expect(screen.queryByTestId('leave-event-button')).not.toBeInTheDocument();
    });

    it('the proposer is offered no movie removal the API would refuse', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, 'p-msw-host', 'Hôte');
      stubHoverCapability();
      server.use(drawnEventHandler(false, 'p-msw-host'), drawnMoviesHandler);

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { level: 2, name: 'Matrix' })).toBeInTheDocument();

      await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
      expect(await screen.findByRole('menu')).toBeInTheDocument();
      expect(screen.queryByRole('menuitem', { name: /retirer matrix/i })).not.toBeInTheDocument();
    });
  });

  describe('modal chaining (single instance)', () => {
    it('open remove, cancel, open leave: consistent labels', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, 'p-msw-bob', 'Bob');
      server.use(...createEventDetailHandlers({ slug, title: 'Soirée démo', isHost: true }));

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Soirée démo' })).toBeInTheDocument();

      await openParticipantsPanel(user);
      await user.click(await screen.findByTestId('remove-participant-p-msw-alice'));
      const dialog1 = await screen.findByTestId('confirm-dialog');
      expect(dialog1).toHaveAttribute('open');
      expect(screen.getByTestId('confirm-dialog-confirm')).toHaveTextContent(/retirer/i);

      await user.click(screen.getByTestId('confirm-dialog-cancel'));
      await waitFor(() => expect(screen.getByTestId('confirm-dialog')).not.toHaveAttribute('open'));

      await user.click(screen.getByTestId('leave-event-button'));
      await waitFor(() => expect(screen.getByTestId('confirm-dialog')).toHaveAttribute('open'));
      expect(screen.getByTestId('confirm-dialog-confirm')).toHaveTextContent(/quitter/i);
      expect(screen.queryByText(/retirer.*alice/i)).not.toBeInTheDocument();
    });
  });

  describe('retrait d’un film (menu de la carte → confirmation)', () => {
    function movieHandler(removed: () => boolean) {
      return http.get(`${TEST_API_V1}/events/${slug}/movies`, () =>
        apiJson<'MovieWithScoreResponse[]'>(
          removed()
            ? []
            : [
                buildEventMovie({
                  _id: 'm-msw-1',
                  eventId: 'evt-msw',
                  participantId: 'p-msw-host',
                  tmdbId: 42,
                  title: 'Matrix',
                  year: '1999',
                  proposerPseudo: 'Hôte',
                  score: 2,
                  up: 2,
                }),
              ]
        )
      );
    }

    it('confirming the modal: DELETE called and the movie disappears from the list', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, 'p-msw-host', 'Hôte');
      stubHoverCapability();
      let deleteCalled = false;
      let removed = false;
      server.use(
        movieHandler(() => removed),
        http.delete(`${TEST_API_V1}/events/${slug}/movies/m-msw-1`, () => {
          deleteCalled = true;
          removed = true;
          return new HttpResponse(null, { status: 204 });
        })
      );

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Matrix' })).toBeInTheDocument();

      await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
      await user.click(await screen.findByRole('menuitem', { name: /retirer matrix/i }));

      const dialog = await screen.findByTestId('confirm-dialog');
      expect(dialog).toHaveAttribute('open');
      expect(dialog).toHaveTextContent(/retirer ce film de la soirée/i);
      expect(dialog).toHaveTextContent(/2 votes/);

      await user.click(screen.getByTestId('confirm-dialog-confirm'));

      await waitFor(() => expect(deleteCalled).toBe(true));
      await waitFor(() =>
        expect(screen.queryByRole('heading', { name: 'Matrix' })).not.toBeInTheDocument()
      );
    });

    it('cancelling the modal: no DELETE sent, the movie stays', async () => {
      const user = userEvent.setup();
      setStoredParticipant(slug, 'p-msw-host', 'Hôte');
      stubHoverCapability();
      let deleteCalled = false;
      server.use(
        movieHandler(() => false),
        http.delete(`${TEST_API_V1}/events/${slug}/movies/m-msw-1`, () => {
          deleteCalled = true;
          return new HttpResponse(null, { status: 204 });
        })
      );

      renderEventDetail(`/e/${slug}`);
      expect(await screen.findByRole('heading', { name: 'Matrix' })).toBeInTheDocument();

      await user.click(await screen.findByRole('button', { name: /plus d.actions.*matrix/i }));
      await user.click(await screen.findByRole('menuitem', { name: /retirer matrix/i }));
      await screen.findByTestId('confirm-dialog');
      await user.click(screen.getByTestId('confirm-dialog-cancel'));

      expect(deleteCalled).toBe(false);
      expect(screen.getByRole('heading', { name: 'Matrix' })).toBeInTheDocument();
    });
  });
});
