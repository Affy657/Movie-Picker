import { buttonClass } from '@/shared/components/Button';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { http, HttpResponse } from 'msw';
import type { QueryClient } from '@tanstack/react-query';
import { AppTestProviders, createTestQueryClient } from '@/test-utils/queryWrapper';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { buildMyEventSummary, buildMyEventWinner } from '@/test-utils/myEventSummary';
import { buildUserProfile } from '@/test-utils/userProfile';
import { apiErrorJson, apiJson } from '@/mocks/apiJson';
import {
  createGroupMembershipHandlers,
  createGroupsHandlers,
  TEST_API_V1,
  type MockGroup,
  type MockListPerson,
} from '@/mocks/handlers';
import { CreateEventDialogContext } from '@/features/events/components/create-event/createEventDialogContext';
import type { FriendGroupMemberStats } from '@/features/groups/api/groupsApi';
import backLinkStyles from '@/shared/components/BackLink.module.css';
import GroupPage from './GroupPage';
import { forgetRecentPages, readRecentPages } from '@/shared/commands/recentPages';
import { server } from '@/mocks/server';

const ALICE: MockListPerson = {
  userId: 'u1',
  handle: 'alice',
  displayName: 'Alice',
  avatarId: null,
  avatarFrame: null,
};
const LEA: MockListPerson = {
  userId: 'u2',
  handle: 'lea',
  displayName: 'Léa Moreau',
  avatarId: null,
  avatarFrame: null,
};
const SAM: MockListPerson = {
  userId: 'u3',
  handle: 'sam',
  displayName: 'Sam',
  avatarId: null,
  avatarFrame: null,
};
const HUGO: MockListPerson = {
  userId: 'u4',
  handle: 'hugo',
  displayName: 'Hugo',
  avatarId: null,
  avatarFrame: null,
};

function signedInAs(person: MockListPerson) {
  return http.get(`${TEST_API_V1}/auth/me`, () =>
    apiJson<'UserProfileResponse'>(
      buildUserProfile({
        userId: person.userId,
        displayName: person.displayName,
        ratingScale: 'five',
      })
    )
  );
}

const JEUDI = buildMyEventSummary({
  id: 'e1',
  slug: 'jeudi',
  title: 'Jeudi ciné',
  date: '2030-11-28',
  time: '21:00',
  theme: 'Polars',
  movieCount: 2,
  participantCount: 3,
  topMovies: [
    { title: 'Heat', posterPath: '/heat.jpg' },
    { title: 'Collateral', posterPath: null },
  ],
  groupId: 'g1',
  groupName: 'Les jeudis ciné',
});

const SAMEDI = buildMyEventSummary({
  id: 'e2',
  slug: 'samedi',
  title: 'Halloween en retard',
  date: '2030-11-30',
  isParticipant: false,
  participantCount: 3,
  groupId: 'g1',
  groupName: 'Les jeudis ciné',
});

const PAST = buildMyEventSummary({
  id: 'e3',
  slug: 'phare',
  title: 'Soirée phare',
  date: '2026-11-19',
  lifecycle: 'finished',
  winnerMovies: [
    buildMyEventWinner({
      title: 'Les Enfants du phare',
      posterPath: '/phare.jpg',
      averageRating: 8.2,
      myRating: 8,
    }),
  ],
  averageRating: 8.2,
  myRating: 8,
  groupId: 'g1',
});

const TO_RATE = buildMyEventSummary({
  id: 'e4',
  slug: 'kyoto',
  title: 'Soirée Kyoto',
  date: '2026-11-12',
  lifecycle: 'finished',
  winnerMovies: [
    buildMyEventWinner({ title: 'Minuit à Kyoto', posterPath: null, averageRating: 9 }),
  ],
  averageRating: 9,
  hasWinnerToRate: true,
  groupId: 'g1',
});

const NO_WINNER = buildMyEventSummary({
  id: 'e5',
  slug: 'courts',
  title: 'Soirée courts métrages',
  date: '2026-11-15',
  lifecycle: 'finished',
  winnerMovies: [],
  groupId: 'g1',
});

const AFTERSUN = {
  tmdbId: 965150,
  mediaType: 'movie' as const,
  title: 'Aftersun',
  year: '2022',
  posterPath: '/aftersun.jpg',
  voteAverage: 7.7,
  runtimeMinutes: 102,
  genreIds: [18],
  memberIds: ['u1', 'u2', 'u3'],
  inGroupWatchlist: false,
};

const PAST_LIVES = {
  ...AFTERSUN,
  tmdbId: 666277,
  title: 'Past Lives',
  posterPath: null,
  memberIds: ['u2', 'u4'],
  inGroupWatchlist: true,
};

const ON_HOLD = buildMyEventSummary({
  id: 'e6',
  slug: 'suspens',
  title: 'Soirée du jeudi 19 novembre',
  date: '2026-11-19',
  lifecycle: 'pending',
  movieCount: 0,
  participantCount: 1,
  groupId: 'g1',
  groupName: 'Les jeudis ciné',
});

const JEUDIS: MockGroup = {
  id: 'g1',
  name: 'Les jeudis ciné',
  role: 'member',
  owner: LEA,
  members: [{ ...LEA, role: 'owner' }, ALICE, SAM, HUGO],
  upcomingNights: [JEUDI, SAMEDI],
  nextNightParticipantIds: ['u2', 'u1', 'u3'],
  pastNights: [PAST, TO_RATE],
};

const PICTURED_JEUDIS: MockGroup = {
  ...JEUDIS,
  stats: {
    nightCount: 16,
    filmCount: 17,
    firstNightDate: '2024-09-05',
    averageRating: 7.8,
    usualWeekday: 4,
  },
  cover: {
    tmdbId: 101,
    mediaType: 'movie',
    title: 'Les Enfants du phare',
    backdropUrl: 'https://image.tmdb.org/t/p/w780/phare.jpg',
  },
};

const MORE = 'Plus d’actions sur le groupe';

function memberStats(
  userId: string,
  overrides: Partial<FriendGroupMemberStats> = {}
): FriendGroupMemberStats {
  return {
    userId,
    proposedCount: 0,
    winningCount: 0,
    ratedWinningCount: 0,
    proposalsAverageRating: null,
    upVotesReceived: 0,
    upVotesCast: 0,
    upVotesOnWinner: 0,
    freshProposalCount: 0,
    nightsAttended: 0,
    nightsSinceJoined: 0,
    nightsHosted: 0,
    ratingsGiven: 0,
    averageRatingGiven: null,
    ...overrides,
  };
}

const RANKED_JEUDIS: MockGroup = {
  ...JEUDIS,
  ranking: {
    nightCount: 16,
    members: [
      memberStats('u2', {
        proposedCount: 18,
        winningCount: 6,
        ratedWinningCount: 6,
        proposalsAverageRating: 8.6,
        nightsAttended: 15,
        nightsSinceJoined: 16,
      }),
      memberStats('u1', {
        proposedCount: 14,
        winningCount: 4,
        ratedWinningCount: 4,
        proposalsAverageRating: 7.8,
        nightsAttended: 8,
        nightsSinceJoined: 16,
      }),
      memberStats('u3', {
        proposedCount: 21,
        winningCount: 2,
        ratedWinningCount: 2,
        proposalsAverageRating: 6.8,
        nightsAttended: 8,
        nightsSinceJoined: 8,
      }),
      memberStats('u4', { proposedCount: 3, nightsAttended: 3, nightsSinceJoined: 16 }),
    ],
  },
};

function LocationProbe() {
  const location = useLocation();
  return (
    <output data-testid="location">
      {location.pathname}
      {location.state ? JSON.stringify(location.state) : ''}
    </output>
  );
}

function renderPage(
  {
    path = '/groupes/g1',
    state,
    client,
  }: { path?: string; state?: unknown; client?: QueryClient } = {},
  openCreateEvent = vi.fn()
) {
  render(
    <AppTestProviders client={client}>
      <CreateEventDialogContext.Provider value={{ open: openCreateEvent, dismiss: vi.fn() }}>
        <MemoryRouter initialEntries={[{ pathname: path, state }]}>
          <Routes>
            <Route path="/groupes/:groupId" element={<GroupPage />} />
            <Route path="/groupes" element={<p>Page Mes groupes</p>} />
            <Route path="/e/:slug" element={<p>Page de la soirée</p>} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </CreateEventDialogContext.Provider>
    </AppTestProviders>
  );
  return { openCreateEvent };
}

describe('GroupPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
  });

  it('heads the page with the group and its people, and opens a new night already in the group', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    const user = userEvent.setup();
    const { openCreateEvent } = renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Les jeudis ciné' })
    ).toBeInTheDocument();
    expect(screen.getByText('Vous, Léa, Sam et Hugo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mes groupes' })).toHaveAttribute('href', '/groupes');
    expect(screen.getByRole('link', { name: 'Mes groupes' }).className).not.toContain(
      backLinkStyles.onPoster
    );
    expect(screen.queryByTestId('faded-banner-image')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Le groupe en chiffres' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Inviter' })).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain(
      'noindex'
    );

    await user.click(screen.getByRole('button', { name: 'Soirée du groupe' }));

    expect(openCreateEvent).toHaveBeenCalledWith({ groupId: 'g1' });
  });

  it('moves the people of the group beside the page on a wide screen', async () => {
    stubMatchMedia((query) => query.includes('min-width: 64rem'));
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const members = await screen.findByRole('region', { name: 'Membres' });
    expect(screen.queryByText('Vous, Léa, Sam et Hugo')).toBeNull();
    expect(within(members).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('region', { name: 'À venir' })).toBeInTheDocument();
  });

  it('remembers the group among the pages opened recently', async () => {
    forgetRecentPages();
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    await screen.findByRole('heading', { level: 1, name: 'Les jeudis ciné' });

    expect(readRecentPages()).toEqual([
      { to: '/groupes/g1', label: 'Les jeudis ciné', kind: 'group' },
    ]);
  });

  it('shows the last film of the group as a banner, then the group in figures', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([PICTURED_JEUDIS]));
    renderPage();

    expect(await screen.findByTestId('faded-banner-image')).toHaveAttribute(
      'src',
      'https://image.tmdb.org/t/p/w1280/phare.jpg'
    );
    expect(
      screen.getByRole('link', {
        name: 'Image tirée de Les Enfants du phare, le dernier film du groupe',
      })
    ).toHaveAttribute('href', expect.stringContaining('/film/101'));
    expect(screen.getByRole('link', { name: 'Mes groupes' }).className).toContain(
      backLinkStyles.onPoster
    );
    const figures = screen.getByRole('list', { name: 'Le groupe en chiffres' });
    const items = within(figures).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '16soirées depuis septembre 2024',
      '17films gagnants',
      '3,9/5note moyenne des films',
      'Jeudile soir le plus fréquent',
    ]);
  });

  it('lets the creator invite people from the head of the page', async () => {
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([{ ...JEUDIS, role: 'owner' }]),
      ...createGroupMembershipHandlers('g1', { members: [{ ...LEA, role: 'owner' }, ALICE] })
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Inviter' }));

    expect(
      await screen.findByRole('heading', { name: 'Membres de «\u00a0Les jeudis ciné\u00a0»' })
    ).toBeInTheDocument();
  });

  it('shows the next night with who comes, its films, and the way to vote or propose', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const upcoming = await screen.findByRole('region', { name: 'À venir' });
    const next = within(upcoming).getByRole('article');
    expect(within(next).getByRole('heading', { name: 'Jeudi ciné' })).toBeInTheDocument();
    expect(within(next).getByRole('link', { name: 'Jeudi ciné' })).toHaveAttribute(
      'href',
      '/e/jeudi'
    );
    expect(next).toHaveTextContent('Polars');
    expect(next).toHaveTextContent('Vous, Léa et Sam venez');
    expect(next).toHaveTextContent('Hugo n’a pas encore rejoint');
    expect(next).toHaveTextContent('21h, dans');
    const films = within(next).getByRole('list', { name: 'Films proposés' });
    expect(within(films).getAllByRole('listitem')).toHaveLength(2);
    expect(films).toHaveTextContent('Heat');
    expect(within(next).getByRole('link', { name: 'Voter' })).toHaveAttribute('href', '/e/jeudi');
    expect(within(next).getByRole('link', { name: 'Proposer un film' })).toHaveAttribute(
      'href',
      '/e/jeudi'
    );
  });

  it('conjugates for the viewer when the viewer has not joined the next night', async () => {
    server.use(signedInAs(HUGO), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const next = within(await screen.findByRole('region', { name: 'À venir' })).getByRole(
      'article'
    );
    expect(next).toHaveTextContent('Vous n’avez pas encore rejoint');
  });

  it('puts the viewer first among the members who have not joined', async () => {
    server.use(
      signedInAs(HUGO),
      ...createGroupsHandlers([{ ...JEUDIS, nextNightParticipantIds: ['u2', 'u1'] }])
    );
    renderPage();

    const next = within(await screen.findByRole('region', { name: 'À venir' })).getByRole(
      'article'
    );
    expect(next).toHaveTextContent('Vous et Sam n’avez pas encore rejoint');
  });

  it('counts who comes on a phone', async () => {
    stubMatchMedia((query) => query.includes('max-width: 767px'));
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const next = within(await screen.findByRole('region', { name: 'À venir' })).getByRole(
      'article'
    );
    expect(next).toHaveTextContent('3 sur 4 viennent');
    expect(next).toHaveTextContent('Hugo n’a pas encore rejoint');
  });

  describe('the films of the next night', () => {
    const titles = ['Heat', 'Collateral', 'Ronin', 'Thief', 'Drive'];
    const crowded = (movieCount: number) => ({
      ...JEUDI,
      movieCount,
      topMovies: titles.map((title) => ({ title, posterPath: null })),
    });

    async function filmsOf(movieCount: number) {
      server.use(
        signedInAs(ALICE),
        ...createGroupsHandlers([{ ...JEUDIS, upcomingNights: [crowded(movieCount)] }])
      );
      renderPage();
      const next = await screen.findByRole('article');
      return within(within(next).getByRole('list', { name: 'Films proposés' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent);
    }

    it('shows three, then how many more were proposed', async () => {
      expect(await filmsOf(9)).toEqual(['Heat', 'Collateral', 'Ronin', '+66 autres films']);
    });

    it('shows four on a phone, then how many more were proposed', async () => {
      stubMatchMedia((query) => query.includes('max-width: 767px'));

      expect(await filmsOf(5)).toEqual(['Heat', 'Collateral', 'Ronin', 'Thief', '+11 autre film']);
    });
  });

  it('shortens the propose button beside the vote button on a phone', async () => {
    stubMatchMedia((query) => query.includes('max-width: 767px'));
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const next = within(await screen.findByRole('region', { name: 'À venir' })).getByRole(
      'article'
    );
    expect(within(next).getByRole('link', { name: 'Proposer un film' })).toHaveTextContent(
      /^Proposer$/
    );
  });

  it('leads with proposing a film while the next night has none', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([
        { ...JEUDIS, upcomingNights: [{ ...JEUDI, movieCount: 0, topMovies: [] }] },
      ])
    );
    renderPage();

    const next = await screen.findByRole('article');
    expect(within(next).queryByRole('link', { name: 'Voter' })).toBeNull();
    expect(within(next).getByRole('link', { name: 'Proposer un film' })).toHaveClass(
      buttonClass({ variant: 'primary' })
    );
  });

  it('opens the night ready to propose a film', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('link', { name: 'Proposer un film' }));

    expect(await screen.findByText('Page de la soirée')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/e/jeudi{"openPropose":true}');
  });

  it('joins the next night in one click when the viewer is not in it yet, then opens it', async () => {
    let joined = false;
    server.use(
      signedInAs(HUGO),
      http.post(`${TEST_API_V1}/events/jeudi/join`, () => {
        joined = true;
        return apiJson<'JoinEventResult'>(
          {
            participant: {
              _id: 'p9',
              eventId: 'e1',
              pseudo: 'Hugo',
              isGuest: false,
              createdAt: '2026-11-01T00:00:00Z',
              updatedAt: '2026-11-01T00:00:00Z',
            },
            isNew: true,
            message: '',
          },
          { status: 201 }
        );
      }),
      ...createGroupsHandlers([{ ...JEUDIS, upcomingNights: [{ ...JEUDI, isParticipant: false }] }])
    );
    const user = userEvent.setup();
    renderPage();

    const next = await screen.findByRole('article');
    expect(within(next).queryByRole('link', { name: 'Voter' })).toBeNull();
    await user.click(within(next).getByRole('button', { name: 'Rejoindre la soirée Jeudi ciné' }));

    expect(await screen.findByText('Page de la soirée')).toBeInTheDocument();
    expect(joined).toBe(true);
    expect(screen.getByTestId('location')).toHaveTextContent('/e/jeudi');
  });

  it('lists the nights after the next one, joinable or open', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([
        {
          ...JEUDIS,
          upcomingNights: [
            JEUDI,
            SAMEDI,
            {
              ...SAMEDI,
              id: 'e5',
              slug: 'mardi',
              title: 'Mardi cinéphile',
              isParticipant: true,
              isCreator: true,
            },
          ],
        },
      ])
    );
    renderPage();

    const upcoming = await screen.findByRole('region', { name: 'À venir' });
    expect(
      within(upcoming).getByRole('button', { name: 'Rejoindre la soirée Halloween en retard' })
    ).toBeInTheDocument();
    expect(upcoming).toHaveTextContent('3 participants');
    expect(within(upcoming).getByRole('link', { name: /Mardi cinéphile/ })).toHaveAttribute(
      'href',
      '/e/mardi'
    );
    expect(within(upcoming).getByRole('link', { name: 'Halloween en retard' })).toHaveAttribute(
      'href',
      '/e/samedi'
    );
  });

  it('names who comes to a later night', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([
        {
          ...JEUDIS,
          upcomingNights: [
            JEUDI,
            {
              ...SAMEDI,
              participantsPreview: [
                { pseudo: 'Léa Moreau', avatarId: '', avatarFrame: null },
                { pseudo: 'Inès', avatarId: '', avatarFrame: null },
                { pseudo: 'Hugo', avatarId: '', avatarFrame: null },
              ],
            },
          ],
        },
      ])
    );
    renderPage();

    expect(await screen.findByRole('region', { name: 'À venir' })).toHaveTextContent(
      'Léa, Inès et Hugo viennent'
    );
  });

  it('keeps a night on hold out of the next night, and lists it apart', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, upcomingNights: [ON_HOLD, JEUDI, SAMEDI] }])
    );
    renderPage();

    const upcoming = await screen.findByRole('region', { name: 'À venir' });
    const next = within(upcoming).getByRole('article');
    expect(next).toHaveTextContent('Jeudi ciné');
    expect(next).not.toHaveTextContent('Soirée du jeudi 19 novembre');
    expect(upcoming).toHaveTextContent('Soirée du jeudi 19 novembre en suspens, sans film choisi.');
    expect(
      within(upcoming).getByRole('link', { name: 'Ouvrir la soirée Soirée du jeudi 19 novembre' })
    ).toHaveAttribute('href', '/e/suspens');
    expect(screen.getByRole('region', { name: 'Membres' })).toHaveTextContent('Vient jeudi');
  });

  it('shows no next night while the only night left is on hold', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([
        { ...JEUDIS, upcomingNights: [ON_HOLD], nextNightParticipantIds: [] },
      ])
    );
    renderPage();

    const upcoming = await screen.findByRole('region', { name: 'À venir' });
    expect(upcoming).toHaveTextContent('Aucune soirée prévue');
    expect(upcoming).toHaveTextContent('Soirée du jeudi 19 novembre en suspens');
    expect(within(upcoming).queryByRole('article')).toBeNull();
    expect(screen.queryByText(/Pas inscrit/)).toBeNull();
  });

  it('lists every finished night of the group in its history, with its winner and ratings', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, pastNights: [PAST, NO_WINNER, TO_RATE] }])
    );
    renderPage();

    const history = await screen.findByRole('region', { name: 'Historique' });
    expect(screen.queryByRole('tablist')).toBeNull();
    const rows = within(history).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    const phare = within(history).getByRole('link', { name: /Soirée phare/ });
    expect(phare).toHaveAttribute('href', '/e/phare');
    expect(phare).toHaveTextContent('Les Enfants du phare');
    expect(phare).toHaveTextContent('Vous 4/5');
    expect(phare).toHaveTextContent('Note moyenne du groupe : 4,1/5');
    expect(within(history).getByRole('link', { name: /Soirée courts métrages/ })).toHaveTextContent(
      'Pas de film retenu'
    );
    expect(within(history).getByRole('link', { name: /Soirée Kyoto/ })).toHaveTextContent(
      'À noter'
    );
  });

  it('gives each film of a night its poster and its own ratings, and the night once', async () => {
    const doubleBill = buildMyEventSummary({
      id: 'e6',
      slug: 'double',
      title: 'Double séance',
      date: '2026-11-17',
      lifecycle: 'finished',
      participantCount: 3,
      winnerMovies: [
        buildMyEventWinner({
          title: 'Le Phare',
          posterPath: '/un.jpg',
          averageRating: 7,
          myRating: 8,
        }),
        buildMyEventWinner({ title: 'La Digue', posterPath: '/deux.jpg', averageRating: 9 }),
      ],
      averageRating: 8,
      myRating: 8,
      hasWinnerToRate: true,
      groupId: 'g1',
    });
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, pastNights: [doubleBill, PAST] }])
    );
    renderPage();

    const history = await screen.findByRole('region', { name: 'Historique' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(2);
    const night = within(history).getByRole('link', { name: /Double séance/ });
    expect(night).toHaveTextContent(
      /Le Phare.*Double séance.*3,5\/5.*Vous 4\/5.*La Digue.*4,5\/5.*À noter/
    );
    expect(night.textContent.match(/Double séance/g)).toHaveLength(1);
    expect(night.textContent.match(/À noter/g)).toHaveLength(1);
    expect(Array.from(night.querySelectorAll('img'), (image) => image.getAttribute('src'))).toEqual(
      [expect.stringContaining('un.jpg'), expect.stringContaining('deux.jpg')]
    );
  });

  it('leaves an unrated film without a mention once the ratings are out of reach', async () => {
    const missed = buildMyEventSummary({
      ...PAST,
      isParticipant: false,
      winnerMovies: [
        buildMyEventWinner({ title: 'Le Phare', averageRating: 7 }),
        buildMyEventWinner({ title: 'La Digue' }),
      ],
      myRating: null,
    });
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, pastNights: [missed] }]));
    renderPage();

    const history = await screen.findByRole('region', { name: 'Historique' });
    const night = within(history).getByRole('link', { name: /Soirée phare/ });
    expect(night).toHaveTextContent('La Digue');
    expect(night).not.toHaveTextContent('À noter');
    expect(night).not.toHaveTextContent('Vous');
  });

  it('links the review of each year of the group from its history', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, pastNights: [PAST] }]),
      http.get(`${TEST_API_V1}/groups/g1/year-reviews`, () =>
        apiJson<'YearReviewYearsResponse'>({ years: [2026] })
      )
    );
    renderPage();

    const history = await screen.findByRole('region', { name: 'Historique' });
    expect(await within(history).findByRole('link', { name: 'Bilan 2026' })).toHaveAttribute(
      'href',
      '/groupes/g1/bilan/2026'
    );
    expect(screen.queryByText(/Votre année/)).toBeNull();
  });

  it('shows the five latest nights first, then all of them on demand', async () => {
    const nights = Array.from({ length: 7 }, (_, index) =>
      buildMyEventSummary({
        id: `old-${index}`,
        slug: `old-${index}`,
        title: `Soirée ${index + 1}`,
        date: `2026-10-${String(20 - index).padStart(2, '0')}`,
        lifecycle: 'finished',
        groupId: 'g1',
      })
    );
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, pastNights: nights }]));
    const user = userEvent.setup();
    renderPage();

    const history = await screen.findByRole('region', { name: 'Historique' });
    expect(within(history).getAllByRole('listitem')).toHaveLength(5);
    await user.click(within(history).getByRole('button', { name: 'Voir les 7 soirées' }));

    const rows = within(history).getAllByRole('listitem');
    expect(rows).toHaveLength(7);
    expect(within(history).queryByRole('button', { name: /Voir les/ })).toBeNull();
    expect(within(rows[5]!).getByRole('link')).toHaveFocus();
  });

  it('asks the poster relay for posters at their display size, not the stored w500', async () => {
    const relayed = (name: string) => `/api/v1/posters/tmdb/w500/${name}.jpg`;
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([
        {
          ...JEUDIS,
          upcomingNights: [
            { ...JEUDI, topMovies: [{ title: 'Heat', posterPath: relayed('heat') }] },
          ],
          pastNights: [
            {
              ...PAST,
              winnerMovies: [
                buildMyEventWinner({ title: 'Les Enfants du phare', posterPath: relayed('phare') }),
              ],
            },
          ],
        },
      ])
    );
    renderPage();

    const upcoming = await screen.findByRole('region', { name: 'À venir' });
    const proposed = within(upcoming).getByRole('list', { name: 'Films proposés' });
    expect(proposed.querySelector('img')?.getAttribute('src')).toMatch(
      /\/api\/v1\/posters\/tmdb\/w185\/heat\.jpg$/
    );
    const phare = within(screen.getByRole('region', { name: 'Historique' })).getByRole('link', {
      name: /Soirée phare/,
    });
    expect(phare.querySelector('img')?.getAttribute('src')).toMatch(
      /\/api\/v1\/posters\/tmdb\/w185\/phare\.jpg$/
    );
  });

  it('tells which members come to the next night', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const members = await screen.findByRole('region', { name: 'Membres' });
    const rows = within(members).getAllByRole('listitem');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Léa Moreau');
    expect(rows[0]).toHaveTextContent('Créateur');
    expect(rows[0]).toHaveTextContent('Vient jeudi');
    expect(rows[1]).toHaveTextContent('Vous');
    expect(rows[3]).toHaveTextContent('Hugo');
    expect(rows[3]).toHaveTextContent('Pas inscrit à jeudi');
  });

  it('leads from a member to their profile', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    const members = await screen.findByRole('region', { name: 'Membres' });

    expect(within(members).getByRole('link', { name: /Léa Moreau/ })).toHaveAttribute(
      'href',
      '/u/lea'
    );
    expect(within(members).getByRole('link', { name: /Hugo/ })).toHaveAttribute('href', '/u/hugo');
  });

  it('offers a new night when none is planned, and hides the films until there are some', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([{ ...JEUDIS, upcomingNights: [], pastNights: [] }])
    );
    const user = userEvent.setup();
    const { openCreateEvent } = renderPage();

    const upcoming = await screen.findByRole('region', { name: 'À venir' });
    expect(upcoming).toHaveTextContent('Aucune soirée prévue');
    await user.click(within(upcoming).getByRole('button', { name: 'Nouvelle soirée' }));
    expect(openCreateEvent).toHaveBeenCalledWith({ groupId: 'g1' });
    expect(screen.queryByRole('region', { name: 'Historique' })).toBeNull();
    expect(screen.queryByText(/Pas inscrit/)).toBeNull();
  });

  it('lets a member leave the group, then goes back to My groups', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: MORE }));
    expect(screen.queryByRole('menuitem', { name: 'Renommer' })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'Quitter le groupe' }));
    const dialog = await screen.findByTestId('leave-group-dialog');
    expect(dialog).toHaveTextContent('Quitter « Les jeudis ciné » ?');
    expect(dialog).toHaveTextContent('Léa pourra vous inviter de nouveau');
    await user.click(within(dialog).getByRole('button', { name: 'Quitter le groupe' }));

    expect(await screen.findByText('Page Mes groupes')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/groupes$/);
  });

  it.each([
    { screenSize: 'a computer', phone: false, crowdSize: 10, firstShown: 8 },
    { screenSize: 'a phone', phone: true, crowdSize: 6, firstShown: 5 },
  ])(
    'shows the first $firstShown members on $screenSize, then all of them on demand',
    async ({ phone, crowdSize, firstShown }) => {
      stubMatchMedia((query) => phone && query.includes('max-width: 767px'));
      const crowd = Array.from({ length: crowdSize }, (_, index) => ({
        userId: `c${index}`,
        handle: `c${index}`,
        displayName: `Membre ${index + 1}`,
        avatarId: null,
      }));
      const total = crowdSize + 2;
      server.use(
        signedInAs(ALICE),
        ...createGroupsHandlers([
          { ...JEUDIS, members: [{ ...LEA, role: 'owner' }, ALICE, ...crowd] },
        ])
      );
      const user = userEvent.setup();
      renderPage();

      const members = await screen.findByRole('region', { name: 'Membres' });
      expect(within(members).getAllByRole('listitem')).toHaveLength(firstShown);
      await user.click(within(members).getByRole('button', { name: `Voir les ${total} membres` }));

      const rows = within(members).getAllByRole('listitem');
      expect(rows).toHaveLength(total);
      expect(rows[firstShown]).toContainElement(document.activeElement as HTMLElement);
    }
  );

  it('shows the films several members want to see, and adds one to the group list', async () => {
    let added: unknown = null;
    server.use(
      signedInAs(ALICE),
      http.post(`${TEST_API_V1}/groups/g1/watchlist/items`, async ({ request }) => {
        added = await request.json();
        return new HttpResponse(null, { status: 201 });
      }),
      ...createGroupsHandlers([{ ...JEUDIS, sharedWishes: [AFTERSUN, PAST_LIVES] }])
    );
    const user = userEvent.setup();
    renderPage();

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    const [aftersun, pastLives, ...others] = within(wishes).getAllByRole('listitem');
    expect(others).toHaveLength(0);
    expect(aftersun).toHaveTextContent('Aftersun');
    expect(aftersun).toHaveTextContent('3 membres');
    expect(within(pastLives!).queryByRole('button', { name: /Ajouter/ })).toBeNull();
    expect(pastLives).toHaveTextContent('Dans la liste');

    await user.click(
      within(aftersun!).getByRole('button', { name: 'Ajouter Aftersun à la liste du groupe' })
    );

    await waitFor(() =>
      expect(added).toMatchObject({ tmdbId: 965150, mediaType: 'movie', title: 'Aftersun' })
    );
    expect(await within(aftersun!).findByText('Dans la liste')).toBeInTheDocument();
    expect(within(wishes).getAllByRole('listitem')[0]).toBe(aftersun);
    expect(within(aftersun!).getByRole('link', { name: 'Aftersun' })).toHaveFocus();
  });

  it('adds two shared wishes at once, each tile waiting on its own', async () => {
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      signedInAs(ALICE),
      http.post(`${TEST_API_V1}/groups/g1/watchlist/items`, async () => {
        await answered;
        return new HttpResponse(null, { status: 201 });
      }),
      ...createGroupsHandlers([
        { ...JEUDIS, sharedWishes: [AFTERSUN, { ...AFTERSUN, tmdbId: 2, title: 'Envie 2' }] },
      ])
    );
    const user = userEvent.setup();
    renderPage();

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    const first = within(wishes).getByRole('button', {
      name: 'Ajouter Aftersun à la liste du groupe',
    });
    const second = within(wishes).getByRole('button', {
      name: 'Ajouter Envie 2 à la liste du groupe',
    });
    await user.click(first);
    await user.click(second);

    expect(first).toHaveAttribute('aria-busy', 'true');
    expect(second).toHaveAttribute('aria-busy', 'true');
    release();
    expect(await within(wishes).findAllByText('Dans la liste')).toHaveLength(2);
  });

  it('leaves the focus where the viewer moved it while a wish was being added', async () => {
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      signedInAs(ALICE),
      http.post(`${TEST_API_V1}/groups/g1/watchlist/items`, async () => {
        await answered;
        return new HttpResponse(null, { status: 201 });
      }),
      ...createGroupsHandlers([
        { ...JEUDIS, sharedWishes: [AFTERSUN, { ...AFTERSUN, tmdbId: 2, title: 'Envie 2' }] },
      ])
    );
    const user = userEvent.setup();
    renderPage();

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    await user.click(
      within(wishes).getByRole('button', { name: 'Ajouter Aftersun à la liste du groupe' })
    );
    const elsewhere = within(wishes).getByRole('link', { name: 'Envie 2' });
    elsewhere.focus();
    release();

    expect(await within(wishes).findByText('Dans la liste')).toBeInTheDocument();
    expect(elsewhere).toHaveFocus();
  });

  it('keeps the failure of one wish on screen while another one is added', async () => {
    server.use(
      signedInAs(ALICE),
      http.post(`${TEST_API_V1}/groups/g1/watchlist/items`, async ({ request }) => {
        const body = (await request.json()) as { tmdbId: number };
        return new HttpResponse(null, { status: body.tmdbId === AFTERSUN.tmdbId ? 500 : 201 });
      }),
      ...createGroupsHandlers([
        { ...JEUDIS, sharedWishes: [AFTERSUN, { ...AFTERSUN, tmdbId: 2, title: 'Envie 2' }] },
      ])
    );
    const user = userEvent.setup();
    renderPage();

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    await user.click(
      within(wishes).getByRole('button', { name: 'Ajouter Aftersun à la liste du groupe' })
    );
    expect(await within(wishes).findByRole('alert')).toBeInTheDocument();
    await user.click(
      within(wishes).getByRole('button', { name: 'Ajouter Envie 2 à la liste du groupe' })
    );

    expect(await within(wishes).findByText('Dans la liste')).toBeInTheDocument();
    expect(within(wishes).getByRole('alert')).toBeInTheDocument();
  });

  it('keeps the shared wishes on screen when a later refresh fails', async () => {
    let attempts = 0;
    server.use(
      signedInAs(ALICE),
      http.get(`${TEST_API_V1}/groups/g1/shared-wishes`, () => {
        attempts += 1;
        return attempts === 1
          ? apiJson<'FriendGroupSharedWishesResponse'>({ items: [AFTERSUN] })
          : apiErrorJson(500, 'internal_error');
      }),
      ...createGroupsHandlers([JEUDIS])
    );
    const client = createTestQueryClient();
    renderPage({ client });

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    await client.invalidateQueries({ queryKey: ['groups', 'shared-wishes'] });

    await waitFor(() => expect(attempts).toBe(2));
    expect(within(wishes).getByRole('link', { name: 'Aftersun' })).toBeInTheDocument();
    expect(screen.queryByText('Impossible de charger les envies communes.')).toBeNull();
  });

  it('says when a shared wish cannot be added, and keeps its button', async () => {
    server.use(
      signedInAs(ALICE),
      http.post(
        `${TEST_API_V1}/groups/g1/watchlist/items`,
        () => new HttpResponse(null, { status: 500 })
      ),
      ...createGroupsHandlers([{ ...JEUDIS, sharedWishes: [AFTERSUN] }])
    );
    const user = userEvent.setup();
    renderPage();

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    const add = within(wishes).getByRole('button', {
      name: 'Ajouter Aftersun à la liste du groupe',
    });
    await user.click(add);

    expect(await within(wishes).findByRole('alert')).toBeInTheDocument();
    expect(add).toBeEnabled();
  });

  it('offers to try the shared wishes again when they do not load', async () => {
    let attempts = 0;
    server.use(
      signedInAs(ALICE),
      http.get(`${TEST_API_V1}/groups/g1/shared-wishes`, () => {
        attempts += 1;
        return attempts === 1
          ? apiErrorJson(500, 'internal_error')
          : apiJson<'FriendGroupSharedWishesResponse'>({ items: [AFTERSUN] });
      }),
      ...createGroupsHandlers([JEUDIS])
    );
    const user = userEvent.setup();
    renderPage();

    const wishes = await screen.findByRole('region', { name: 'Envies communes' });
    expect(
      await within(wishes).findByText('Impossible de charger les envies communes.')
    ).toBeInTheDocument();

    await user.click(within(wishes).getByRole('button', { name: 'Réessayer' }));

    expect(await within(wishes).findByRole('link', { name: 'Aftersun' })).toBeInTheDocument();
  });

  it('ends the shared wishes with a link to the page that lists them all', async () => {
    const wishes = Array.from({ length: 9 }, (_, index) => ({
      ...AFTERSUN,
      tmdbId: index + 1,
      title: `Envie ${index + 1}`,
    }));
    server.use(signedInAs(ALICE), ...createGroupsHandlers([{ ...JEUDIS, sharedWishes: wishes }]));
    renderPage();

    const section = await screen.findByRole('region', { name: 'Envies communes' });
    expect(within(section).getAllByRole('link', { name: /^Envie/ })).toHaveLength(7);
    expect(within(section).getByRole('link', { name: 'Tout voir, 9 films' })).toHaveAttribute(
      'href',
      '/groupes/g1/envies-communes'
    );
  });

  it('leaves out the shared wishes while no film is in two lists', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    await screen.findByRole('region', { name: 'À venir' });
    expect(screen.queryByRole('region', { name: 'Envies communes' })).toBeNull();
  });

  it('lets the creator rename and delete the group', async () => {
    server.use(signedInAs(LEA), ...createGroupsHandlers([{ ...JEUDIS, role: 'owner' }]));
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: MORE }));
    expect(screen.queryByRole('menuitem', { name: 'Quitter le groupe' })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'Renommer' }));
    const name = await screen.findByRole('textbox', { name: 'Nom' });
    await user.clear(name);
    await user.type(name, 'Les vendredis ciné');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Les vendredis ciné' })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: MORE }));
    await user.click(screen.getByRole('menuitem', { name: 'Supprimer le groupe' }));
    const dialog = await screen.findByTestId('delete-group-dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Supprimer le groupe' }));

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/groupes$/));
  });

  it('opens the members dialog from the settings menu', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([JEUDIS]),
      ...createGroupMembershipHandlers('g1', { members: [{ ...LEA, role: 'owner' }, ALICE] })
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: MORE }));
    await user.click(screen.getByRole('menuitem', { name: 'Membres' }));

    expect(
      await screen.findByRole('heading', { name: 'Membres de «\u00a0Les jeudis ciné\u00a0»' })
    ).toBeInTheDocument();
  });

  it('opens the members dialog right away for a group just created', async () => {
    server.use(
      signedInAs(LEA),
      ...createGroupsHandlers([{ ...JEUDIS, role: 'owner' }]),
      ...createGroupMembershipHandlers('g1', { members: [{ ...LEA, role: 'owner' }] })
    );
    renderPage({ state: { openMembers: true } });

    expect(
      await screen.findByRole('heading', { name: 'Membres de «\u00a0Les jeudis ciné\u00a0»' })
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('location')).toHaveTextContent(/^\/groupes\/g1$/)
    );
  });

  it('shows the top three of the chosen stat beside the page', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([RANKED_JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    const ranking = await screen.findByRole('region', { name: 'Classement' });
    const top = await within(ranking).findByRole('list', { name: 'Podium' });
    const places = within(top).getAllByRole('listitem');
    expect(places).toHaveLength(3);
    expect(places[0]).toHaveTextContent(/1.*Léa Moreau.*4,3\/5/);
    expect(places[1]).toHaveTextContent(/2.*Vous.*3,9\/5/);
    expect(places[2]).toHaveTextContent(/3.*Sam.*3,4\/5/);

    await user.click(within(ranking).getByRole('button', { name: /Statistique comparée/ }));
    await user.click(screen.getByRole('option', { name: 'Soirées' }));

    expect(
      within(within(ranking).getByRole('list', { name: 'Podium' })).getAllByRole('listitem')[0]
    ).toHaveTextContent(/1.*Léa Moreau.*15/);
  });

  it('starts the top three on the first stat where someone is ranked', async () => {
    server.use(
      signedInAs(ALICE),
      ...createGroupsHandlers([
        {
          ...JEUDIS,
          ranking: {
            nightCount: 2,
            members: [
              memberStats('u2', {
                proposedCount: 2,
                winningCount: 1,
                ratedWinningCount: 1,
                proposalsAverageRating: 8,
                nightsAttended: 2,
                nightsSinceJoined: 2,
              }),
              memberStats('u1', { proposedCount: 1, nightsAttended: 2, nightsSinceJoined: 2 }),
            ],
          },
        },
      ])
    );
    renderPage();

    const ranking = await screen.findByRole('region', { name: 'Classement' });
    const top = await within(ranking).findByRole('list', { name: 'Podium' });
    expect(within(ranking).getByRole('button', { name: /Statistique comparée/ })).toHaveTextContent(
      'Victoires'
    );
    expect(within(top).getAllByRole('listitem')[0]).toHaveTextContent(/1.*Léa Moreau.*1/);
  });

  it('opens the whole ranking in a window, on the stat already chosen', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([RANKED_JEUDIS]));
    const user = userEvent.setup();
    renderPage();

    const ranking = await screen.findByRole('region', { name: 'Classement' });
    await user.click(await within(ranking).findByRole('button', { name: 'Tout le classement' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('16 soirées');
    expect(dialog).not.toHaveTextContent('tous groupes confondus');
    expect(within(dialog).queryByRole('list', { name: 'Podium' })).toBeNull();
    expect(within(dialog).getByText('Qui propose les meilleurs films ?')).toBeInTheDocument();
    const ranked = within(
      within(dialog).getByRole('list', { name: 'Membres classés' })
    ).getAllByRole('listitem');
    expect(ranked).toHaveLength(3);
    expect(ranked[0]).toHaveTextContent(/1.*Léa Moreau.*6 films notés.*4,3\/5/);
    expect(ranked[1]).toHaveTextContent(/2.*Vous.*4 films notés.*3,9\/5/);
    expect(dialog).toHaveTextContent('Pas encore classés');
    expect(dialog).toHaveTextContent('Aucun film gagnant pour l’instant');

    expect(within(dialog).queryByText(/Note moyenne donnée à ses films gagnants/)).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Comment c’est calculé' }));
    expect(
      within(dialog).getByText(/Note moyenne donnée à ses films gagnants/)
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Statistique comparée/ }));
    await user.click(within(dialog).getByRole('option', { name: 'Soirées' }));
    expect(within(dialog).getByText('Qui a fait le plus de soirées ?')).toBeInTheDocument();
    const rows = within(within(dialog).getByRole('list', { name: 'Membres classés' })).getAllByRole(
      'listitem'
    );
    expect(rows[1]).toHaveTextContent('Ex æquo, soirées terminées');
    expect(rows[3]).toHaveTextContent(/4.*Hugo.*soirées terminées.*3/);
  });

  it('leaves the ranking out until a member has a finished night', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([JEUDIS]));
    renderPage();

    await screen.findByRole('region', { name: 'À venir' });
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Classement' })).toBeNull());
  });

  it('offers to try the ranking again when it does not load, the rest of the page staying', async () => {
    let attempts = 0;
    server.use(
      signedInAs(ALICE),
      http.get(`${TEST_API_V1}/groups/g1/ranking`, () => {
        attempts += 1;
        return attempts === 1
          ? apiErrorJson(500, 'internal_error')
          : apiJson<'FriendGroupRankingResponse'>(RANKED_JEUDIS.ranking!);
      }),
      ...createGroupsHandlers([RANKED_JEUDIS])
    );
    const user = userEvent.setup();
    renderPage();

    const ranking = await screen.findByRole('region', { name: 'Classement' });
    expect(
      await within(ranking).findByText('Impossible de charger le classement.')
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'À venir' })).toBeInTheDocument();

    await user.click(within(ranking).getByRole('button', { name: 'Réessayer' }));

    expect(await within(ranking).findByRole('list', { name: 'Podium' })).toBeInTheDocument();
  });

  it('says the group cannot be found, without crashing', async () => {
    server.use(signedInAs(ALICE), ...createGroupsHandlers([]));
    renderPage({ path: '/groupes/inconnu' });

    expect(await screen.findByText('Groupe introuvable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mes groupes' })).toHaveAttribute('href', '/groupes');
  });
});
