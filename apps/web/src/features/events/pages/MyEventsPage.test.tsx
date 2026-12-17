import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { http } from 'msw';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import { type MyEventSummary } from '@/features/events/types';
import { buildMyEventSummary, buildMyEventWinner } from '@/test-utils/myEventSummary';
import { buildUserProfile } from '@/test-utils/userProfile';
import { buildEventConfig } from '@/test-utils/eventDetail';
import MyEventsPage from '@/features/events/pages/MyEventsPage';
import CreateEventDialogProvider from '@/features/events/components/create-event/CreateEventDialogProvider';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1 } from '@/mocks/handlers';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { setStoredParticipant } from '@/shared/utils/eventIdentityStorage';
import { server } from '@/mocks/server';

function clearGuestParticipantKeys() {
  const toRemove: string[] = [];
  for (let i = 0; i < sessionStorage.length; i++) {
    const k = sessionStorage.key(i);
    if (k?.startsWith('moviepicker_participant_')) toRemove.push(k);
  }
  for (const k of toRemove) sessionStorage.removeItem(k);
}

function renderMyEvents() {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={['/my-events']}>
        <Routes>
          <Route path="/my-events" element={<MyEventsPage />} />
          <Route path="/login" element={<div data-testid="route-login" />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

const authMeHandler = http.get(`${TEST_API_V1}/auth/me`, () =>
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

function myEventsHandler(
  activeEvents: Partial<MyEventSummary>[],
  finishedEvents: Partial<MyEventSummary>[],
  totals: { active: number; finished: number }
) {
  return http.get(`${TEST_API_V1}/events/mine`, ({ request }) => {
    const url = new URL(request.url);
    const scope = url.searchParams.get('scope');
    return apiJson<'MyEventsListResponse'>({
      events: (scope === 'finished' ? finishedEvents : activeEvents).map(buildMyEventSummary),
      hasMore: false,
      totalActive: totals.active,
      totalFinished: totals.finished,
    });
  });
}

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

describe('MyEventsPage (MSW)', () => {
  afterEach(() => {
    clearGuestParticipantKeys();
  });

  it('opens the creation window over the page from the empty state', async () => {
    const user = userEvent.setup();
    server.use(authMeHandler, myEventsHandler([], [], { active: 0, finished: 0 }));
    render(
      <AppTestProviders>
        <MemoryRouter initialEntries={['/my-events']}>
          <CreateEventDialogProvider>
            <Routes>
              <Route path="/my-events" element={<MyEventsPage />} />
            </Routes>
          </CreateEventDialogProvider>
        </MemoryRouter>
      </AppTestProviders>
    );

    await user.click(await screen.findByRole('button', { name: 'Créer une soirée' }));

    expect(await screen.findByRole('dialog', { name: 'Nouvelle soirée' })).toBeInTheDocument();
  });

  it('lists what to handle, then the upcoming nights, then the history, on one page', async () => {
    server.use(
      authMeHandler,
      myEventsHandler(
        [
          {
            id: 'p1',
            slug: 'en-suspens',
            title: 'Soirée en suspens',
            date: '2020-01-01',
            time: '20:00',
            createdAt: '2019-01-01T00:00:00Z',
            updatedAt: '2020-01-02T00:00:00Z',
            isCreator: true,
            isParticipant: true,
            lifecycle: 'pending',
            participantCount: 1,
            movieCount: 0,
            autoCloseAt: '2099-01-01T00:00:00Z',
          },
          {
            id: 'e1',
            slug: 'ma-soiree',
            title: 'Chez moi',
            date: '2035-08-01',
            time: '22:00',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-02T00:00:00Z',
            isCreator: true,
            isParticipant: true,
            lifecycle: 'upcoming',
            participantCount: 4,
            movieCount: 2,
            maxParticipants: 8,
          },
          {
            id: 'e2',
            slug: 'autre',
            title: 'Chez Bob',
            date: '2035-09-01',
            time: '20:00',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-01-03T00:00:00Z',
            isCreator: false,
            isParticipant: true,
            lifecycle: 'live',
            participantCount: 6,
            movieCount: 1,
          },
        ],
        [
          {
            id: 'f1',
            slug: 'passee',
            title: 'Soirée passée',
            date: '2020-01-01',
            time: '20:00',
            createdAt: '2019-01-01T00:00:00Z',
            updatedAt: '2020-01-02T00:00:00Z',
            isCreator: true,
            isParticipant: true,
            lifecycle: 'finished',
            participantCount: 2,
            movieCount: 1,
          },
        ],
        { active: 3, finished: 1 }
      )
    );

    renderMyEvents();

    await screen.findByRole('heading', { name: /à traiter/i }, { timeout: 5000 });
    await screen.findByRole('link', { name: /Soirée passée/i });
    const sectionTitles = screen
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(sectionTitles).toEqual(['À traiter', 'À venir', 'Historique']);
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Mes soirées', level: 1 })).not.toHaveClass(
      'visually-hidden'
    );
    expect(screen.getByText('Soirée en suspens')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /choisir le film/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /clôturer sans film/i })).toBeInTheDocument();

    const hostedLink = screen.getByRole('link', { name: /Chez moi/i });
    expect(hostedLink).toHaveAttribute('href', '/e/ma-soiree');
    expect(within(hostedLink).getByText('4 participants, 2 films')).toBeInTheDocument();

    const joinedLink = screen.getByRole('link', { name: /Chez Bob/i });
    expect(joinedLink).toHaveAttribute('href', '/e/autre');
    expect(screen.getByText('En cours')).toBeInTheDocument();

    const outsideCards = { selector: ':not(li *):not(article *)' };
    expect(
      within(screen.getByRole('region', { name: 'À venir' })).queryByText('2', outsideCards)
    ).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Historique' })).queryByText('1', outsideCards)
    ).toBeNull();

    expect(document.title).toBe(pageTitle('Mes soirées'));
  });

  it('lists a pending night with a film drawn in what to handle, and ends it keeping the film', async () => {
    const user = userEvent.setup();
    let closed = 0;
    server.use(
      authMeHandler,
      http.post(`${TEST_API_V1}/events/deux-films/close`, () => {
        closed += 1;
        return apiJson<'CloseEventResponse'>({
          _id: 'e1',
          title: 'Soirée',
          date: '2030-01-01',
          time: '20:30',
          slug: 'soiree',
          config: null,
          closedAt: '2030-01-01T23:00:00Z',
          winnerMovieIds: [],
          createdAt: '2026-01-01T00:00:00Z',
          updatedAt: '2030-01-01T23:00:00Z',
          message: 'closed',
        });
      }),
      myEventsHandler(
        [
          {
            id: 'p2',
            slug: 'deux-films',
            title: 'Soirée à deux films',
            date: '2020-01-01',
            time: '20:00',
            createdAt: '2019-01-01T00:00:00Z',
            updatedAt: '2020-01-02T00:00:00Z',
            isCreator: true,
            isParticipant: true,
            lifecycle: 'pending',
            participantCount: 2,
            movieCount: 3,
            autoCloseAt: '2099-01-01T00:00:00Z',
            winnerMovies: [buildMyEventWinner({ title: 'Matrix', posterPath: null })],
          },
        ],
        [],
        { active: 1, finished: 0 }
      )
    );

    renderMyEvents();

    const toHandle = await screen.findByRole('region', { name: /à traiter/i }, { timeout: 5000 });
    expect(within(toHandle).getByText('Soirée à deux films')).toBeInTheDocument();
    expect(
      within(toHandle).getByText(/un film est tiré, il en reste à tirer/i)
    ).toBeInTheDocument();
    expect(within(toHandle).queryByText(/aucun film n'a été choisi/i)).not.toBeInTheDocument();
    expect(within(toHandle).getByRole('link', { name: 'Tirer un film de plus' })).toHaveAttribute(
      'href',
      '/e/deux-films'
    );
    expect(
      within(toHandle).queryByRole('button', { name: /clôturer sans film/i })
    ).not.toBeInTheDocument();

    await user.click(within(toHandle).getByRole('button', { name: 'Terminer la soirée' }));
    const dialog = await screen.findByRole('dialog', { name: /^terminer la soirée/i });
    expect(within(dialog).getByText(/films déjà tirés/i)).toBeInTheDocument();
    expect(closed).toBe(0);
    await user.click(within(dialog).getByRole('button', { name: 'Terminer la soirée' }));

    await waitFor(() => expect(closed).toBe(1));
  });

  it('offers no leave on a joined night whose wheel already picked a movie', async () => {
    const joinedNight: Partial<MyEventSummary> = {
      slug: 'autre',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-03T00:00:00Z',
      isCreator: false,
      isParticipant: true,
      lifecycle: 'live',
      participantCount: 6,
      movieCount: 1,
    };
    server.use(
      authMeHandler,
      myEventsHandler(
        [
          {
            ...joinedNight,
            id: 'e2',
            title: 'Chez Bob',
            date: '2035-09-01',
            time: '20:00',
            winnerMovies: [buildMyEventWinner({ title: 'Parasite', posterPath: null })],
          },
          {
            ...joinedNight,
            id: 'e3',
            slug: 'encore-ouverte',
            title: 'Chez Chloé',
            date: '2035-09-02',
            time: '20:00',
          },
        ],
        [],
        { active: 2, finished: 0 }
      )
    );

    renderMyEvents();

    await screen.findByRole('link', { name: /Chez Bob/i }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: /Options pour Chez Chloé/i })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Options pour Chez Bob/i })
    ).not.toBeInTheDocument();
  });

  it('history: open the menu and delete a finished hosted movie night', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    let deleteCalled = false;
    server.use(
      authMeHandler,
      myEventsHandler(
        [],
        [
          {
            id: 'e3',
            slug: 'terminee',
            title: 'Soirée passée',
            date: '2020-01-01',
            time: '20:00',
            createdAt: '2019-01-01T00:00:00Z',
            updatedAt: '2020-01-02T00:00:00Z',
            isCreator: true,
            isParticipant: true,
            lifecycle: 'finished',
            participantCount: 2,
            movieCount: 5,
          },
        ],
        { active: 0, finished: 1 }
      ),
      http.delete(`${TEST_API_V1}/events/terminee`, () => {
        deleteCalled = true;
        return apiJson<'DeleteEventResponse'>({
          eventId: 'e3',
          slug: 'terminee',
          message: 'ok',
          removedParticipants: 2,
          removedMovies: 5,
          removedVotes: 0,
          removedSeenMarks: 0,
          removedRatings: 0,
        });
      })
    );

    renderMyEvents();

    await screen.findByRole('link', { name: /Soirée passée/i }, { timeout: 5000 });

    await user.click(screen.getByRole('button', { name: /Options pour Soirée passée/i }));
    await user.click(screen.getByRole('menuitem', { name: /supprimer/i }));

    const openDialog = screen.getAllByTestId('confirm-dialog').find((d) => d.hasAttribute('open'))!;
    await user.click(within(openDialog).getByTestId('confirm-dialog-confirm'));

    await waitFor(() => expect(deleteCalled).toBe(true));
  });

  it('history: a participant is offered no removal the API would refuse on a finished night', async () => {
    setStoredParticipant('rejointe-terminee', 'part-1', 'Alice');
    let removeCalled = false;
    server.use(
      authMeHandler,
      myEventsHandler(
        [],
        [
          {
            id: 'e4',
            slug: 'rejointe-terminee',
            title: 'Soirée rejointe',
            date: '2020-01-01',
            time: '20:00',
            createdAt: '2019-01-01T00:00:00Z',
            updatedAt: '2020-01-02T00:00:00Z',
            isCreator: false,
            isParticipant: true,
            lifecycle: 'finished',
            participantCount: 3,
            movieCount: 2,
            winnerMovies: [buildMyEventWinner({ title: 'Parasite', posterPath: null })],
          },
        ],
        { active: 0, finished: 1 }
      ),
      http.delete(`${TEST_API_V1}/events/rejointe-terminee/participants/part-1`, () => {
        removeCalled = true;
        return apiJson<'RemoveParticipantResponse'>({
          participantId: 'part-1',
          eventId: 'e4',
          removedMovies: 0,
          message: '',
        });
      })
    );

    renderMyEvents();

    await screen.findByRole('link', { name: /Soirée rejointe/i }, { timeout: 5000 });

    expect(
      screen.queryByRole('button', { name: /Options pour Soirée rejointe/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: /retirer de mon historique/i })
    ).not.toBeInTheDocument();
    expect(removeCalled).toBe(false);
  });

  function finishedHostedNight(overrides: Partial<MyEventSummary> = {}): Partial<MyEventSummary> {
    return {
      id: 'e5',
      slug: 'avant-le-groupe',
      title: 'Soirée sans groupe',
      date: '2020-01-01',
      time: '20:00',
      createdAt: '2019-01-01T00:00:00Z',
      updatedAt: '2020-01-02T00:00:00Z',
      isCreator: true,
      isParticipant: true,
      lifecycle: 'finished',
      participantCount: 3,
      movieCount: 2,
      ...overrides,
    };
  }

  function myGroupsHandler(groups: { id: string; name: string }[]) {
    return http.get(`${TEST_API_V1}/groups`, () =>
      apiJson<'MyGroupsResponse'>({
        groups: groups.map((group) => ({
          ...group,
          role: 'owner',
          ownerId: 'u1',
          ownerDisplayName: 'Alice',
          memberCount: 3,
          memberPreview: [],
          createdAt: '2019-01-01T00:00:00Z',
          updatedAt: '2019-01-01T00:00:00Z',
        })),
        invitations: [],
        nextNights: [],
        showcases: [],
      })
    );
  }

  it('history: the host files a finished night into one of their groups', async () => {
    const user = userEvent.setup();
    const bodies: unknown[] = [];
    server.use(
      authMeHandler,
      myGroupsHandler([{ id: 'g1', name: 'Les copains du jeudi' }]),
      myEventsHandler([], [finishedHostedNight()], { active: 0, finished: 1 }),
      http.patch(`${TEST_API_V1}/events/avant-le-groupe/config`, async ({ request }) => {
        bodies.push(await request.json());
        return apiJson<'EventConfigResponse'>(buildEventConfig({ groupId: 'g1' }));
      })
    );

    renderMyEvents();

    await screen.findByRole('link', { name: /Soirée sans groupe/i }, { timeout: 5000 });
    await user.click(screen.getByRole('button', { name: /Options pour Soirée sans groupe/i }));
    await user.click(await screen.findByRole('menuitem', { name: 'Ajouter à un groupe' }));
    await user.click(await screen.findByRole('radio', { name: /Les copains du jeudi/ }));
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(bodies).toEqual([{ groupId: 'g1' }]));
  });

  it('history: offers no group choice to a host without group', async () => {
    const user = userEvent.setup();
    server.use(
      authMeHandler,
      myGroupsHandler([]),
      myEventsHandler([], [finishedHostedNight()], { active: 0, finished: 1 })
    );

    renderMyEvents();

    await screen.findByRole('link', { name: /Soirée sans groupe/i }, { timeout: 5000 });
    await user.click(screen.getByRole('button', { name: /Options pour Soirée sans groupe/i }));

    expect(
      await screen.findByRole('menuitem', { name: 'Refaire cette soirée' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Ajouter à un groupe' })).not.toBeInTheDocument();
  });

  it('history: a failed load offers a retry instead of an empty search result', async () => {
    const user = (await import('@testing-library/user-event')).default.setup();
    let historyCalls = 0;
    server.use(
      authMeHandler,
      http.get(`${TEST_API_V1}/events/mine`, ({ request }) => {
        const finished = new URL(request.url).searchParams.get('scope') === 'finished';
        if (finished && ++historyCalls === 1) {
          return apiErrorJson(500, 'internal_error');
        }
        return apiJson<'MyEventsListResponse'>({
          events: finished
            ? [
                buildMyEventSummary({
                  id: 'e7',
                  slug: 'passee',
                  title: 'Soirée passée',
                  date: '2020-01-01',
                  time: '20:00',
                  createdAt: '2019-01-01T00:00:00Z',
                  updatedAt: '2020-01-02T00:00:00Z',
                  isCreator: true,
                  isParticipant: true,
                  lifecycle: 'finished',
                  participantCount: 2,
                  movieCount: 1,
                }),
              ]
            : [],
          hasMore: false,
          totalActive: 0,
          totalFinished: 1,
        });
      })
    );

    renderMyEvents();

    expect(await screen.findByRole('alert', {}, { timeout: 5000 })).toHaveTextContent(
      'Une erreur interne s’est produite.'
    );
    expect(screen.queryByText(/aucune soirée ne correspond/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /réessayer/i }));

    expect(await screen.findByRole('link', { name: /Soirée passée/i })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('history: keeps no search, filter nor sort above the nights', async () => {
    server.use(
      authMeHandler,
      myEventsHandler(
        [],
        [
          {
            id: 'e5',
            slug: 'avec-film',
            title: 'Soirée avec film',
            date: '2020-01-01',
            time: '20:00',
            createdAt: '2019-01-01T00:00:00Z',
            updatedAt: '2020-01-02T00:00:00Z',
            isCreator: true,
            isParticipant: true,
            lifecycle: 'finished',
            participantCount: 2,
            movieCount: 3,
            winnerMovies: [buildMyEventWinner({ title: 'Matrix', posterPath: null })],
          },
        ],
        { active: 0, finished: 1 }
      )
    );

    renderMyEvents();

    await screen.findByRole('link', { name: /Soirée avec film/i }, { timeout: 5000 });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /filtres/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /à traiter/i })).not.toBeInTheDocument();
  });
});
