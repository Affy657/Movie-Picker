import { describe, it, expect, beforeAll, afterEach, afterAll, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { setupServer } from 'msw/node';
import { http } from 'msw';
import { apiErrorJson, apiJson, type ApiSchemas } from '@/mocks/apiJson';
import { buildEventConfig, buildEventDetail } from '@/test-utils/eventDetail';
import { buildEventMovie } from '@/test-utils/eventMovie';
import { buildUserProfile } from '@/test-utils/userProfile';
import NightRecapPage from '@/features/events/pages/NightRecapPage';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { TEST_API_V1, authMeGuestHandler } from '@/mocks/handlers';
import { setSessionHint } from '@/features/auth/session-hint';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { stubMatchMedia } from '@/test-utils/matchMedia';

const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/shared/hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track }),
}));

const slug = 'recap-msw';
const NIGHT_SLUG = 'soiree-privee';
const ME = buildUserProfile({
  userId: 'u-sofia',
  displayName: 'Sofia',
  emailMasked: 's***@test.local',
  uiTheme: 'light',
  accentColor: 'default',
  handle: 'sofia',
  bio: null,
  isProfilePublic: true,
  avatarId: 'alpha',
  ratingScale: 'ten',
});

type NightOptions = {
  winners?: string[];
  isFinished?: boolean;
  myParticipantId?: string | null;
  ratings?: Record<string, Array<{ participantId: string; value: number }>>;
  theme?: string | null;
  date?: string;
  lifecycle?: 'upcoming' | 'live' | 'finished';
  letterboxdRatings?: boolean;
};

function recapPayload(options: NightOptions): ApiSchemas['NightRecapResponse'] {
  const ratings = options.ratings ?? { 'm-heat': RATED };
  const movies = [
    movie('m-heat', 'Heat', '1995', ratings['m-heat'] ?? []),
    movie('m-inception', 'Inception', '2010', ratings['m-inception'] ?? []),
  ];
  const winners = options.winners ?? ['m-heat'];
  return {
    recapSlug: slug,
    eventSlug: options.myParticipantId ? NIGHT_SLUG : null,
    title: 'Soirée du vendredi',
    date: options.date ?? '2026-09-18',
    time: '20:30',
    winnerMovies: winners.flatMap((movieId) => movies.filter((film) => film._id === movieId)),
    isFinished: options.isFinished ?? true,
    closedAt: null,
    lifecycle: options.lifecycle ?? (options.isFinished === false ? 'live' : 'finished'),
    winners: winners.map((movieId) => ({
      movieId,
      pickMethod: 'wheel' as const,
      pickedAt: '2026-09-18T19:00:00Z',
    })),
    participantCount: 4,
    movieCount: 12,
    myParticipant: options.myParticipantId
      ? {
          _id: options.myParticipantId,
          eventId: 'evt-recap',
          pseudo: 'Sofia',
          isGuest: false,
          createdAt: '2026-09-18T18:00:00Z',
          updatedAt: '2026-09-18T18:00:00Z',
        }
      : null,
    participants: buildEventDetail({
      participants: [
        { _id: 'p-claire', pseudo: 'Claire', isCreator: true, avatarId: 'alpha', handle: 'claire' },
        { _id: 'p-marius', pseudo: 'Marius', avatarId: 'beta' },
        { _id: 'p-yanis', pseudo: 'Yanis' },
        { _id: 'p-sofia', pseudo: 'Sofia', avatarId: 'gamma' },
      ],
    }).participants,
    config: buildEventConfig({
      theme: options.theme ?? 'Thriller des années 90',
      letterboxdRatings: options.letterboxdRatings ?? false,
    }),
  };
}

function movie(
  id: string,
  title: string,
  year: string,
  ratings: Array<{ participantId: string; value: number }>
) {
  return buildEventMovie({
    _id: id,
    eventId: 'evt-recap',
    participantId: 'p-marius',
    tmdbId: 949,
    title,
    year,
    proposerPseudo: 'Marius',
    score: 3,
    up: 3,
    runtimeMinutes: 170,
    ratings: ratings.map((r) => ({ ...r, updatedAt: '2026-09-19T08:00:00Z' })),
  });
}

const RATED = [
  { participantId: 'p-claire', value: 9 },
  { participantId: 'p-marius', value: 10 },
  { participantId: 'p-yanis', value: 7 },
];

function ratingRows(card: HTMLElement) {
  const notes = within(card).getAllByRole('region', { name: 'Les notes de la soirée' });
  return notes.flatMap((section) => within(section).getAllByRole('listitem'));
}

function renderRecap(path = `/r/${slug}`) {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/r/:slug" element={<NightRecapPage />} />
          <Route path="/e/:slug" element={<div data-testid="route-night" />} />
          <Route path="/new" element={<div data-testid="route-new" />} />
          <Route path="/register" element={<div data-testid="route-register" />} />
          <Route path="/u/:handle" element={<div data-testid="route-profile" />} />
          <Route path="/" element={<div data-testid="route-home" />} />
        </Routes>
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('NightRecapPage (MSW)', () => {
  const server = setupServer(authMeGuestHandler);

  function serveNight(options: NightOptions = {}) {
    server.use(
      http.get(`${TEST_API_V1}/recaps/${slug}`, () =>
        apiJson<'NightRecapResponse'>(recapPayload(options))
      )
    );
  }

  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  beforeEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
  });
  afterEach(() => {
    server.resetHandlers();
    sessionStorage.clear();
    localStorage.clear();
  });
  afterAll(() => server.close());

  it('shows a visitor the night, its chosen movie, the average and every participant with their rating', async () => {
    serveNight();

    renderRecap();

    expect(await screen.findByRole('heading', { name: 'Soirée du vendredi' })).toBeInTheDocument();
    expect(screen.getByText('Le recap de la soirée')).toBeInTheDocument();
    expect(screen.getByText(/vendredi 18 septembre 2026/)).toBeInTheDocument();
    expect(screen.getByText('4 participants')).toBeInTheDocument();
    expect(screen.getByText('12 films proposés')).toBeInTheDocument();
    expect(screen.getByText('Thriller des années 90')).toBeInTheDocument();
    const card = screen.getByRole('region', { name: 'Le film de la soirée' });
    expect(within(card).getByText('Heat')).toBeInTheDocument();
    expect(within(card).getByText('1995')).toBeInTheDocument();
    expect(within(card).getByText('2h50')).toBeInTheDocument();
    expect(within(card).getByText('Moyenne 4,3/5, 3 notes')).toBeInTheDocument();
    const rows = ratingRows(card);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Marius');
    expect(rows[0]).toHaveTextContent('5/5');
    expect(rows[1]).toHaveTextContent('Claire');
    expect(rows[1]).toHaveTextContent('4,5/5');
    expect(rows[3]).toHaveTextContent('Sofia');
    expect(rows[3]).toHaveTextContent('Pas encore noté');
    expect(within(card).getByRole('link', { name: 'Claire' })).toHaveAttribute('href', '/u/claire');
    expect(screen.queryByText('Collateral')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Noter/ })).not.toBeInTheDocument();
    expect(document.title).toBe('Soirée du vendredi, le recap | Movie Picker');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain(
      'noindex'
    );
  });

  it('gives the Letterboxd rating of the chosen movie when the night shows Letterboxd ratings', async () => {
    serveNight({ letterboxdRatings: true });
    server.use(
      http.get(`${TEST_API_V1}/movies/tmdb/949/letterboxd-rating`, () =>
        apiJson<'LetterboxdRatingResponse'>({
          rating: { average: 4.2, count: 900, url: 'https://letterboxd.com/film/heat/' },
        })
      )
    );

    renderRecap();

    const card = await screen.findByRole('region', { name: 'Le film de la soirée' });
    expect(await within(card).findByTitle('Note moyenne Letterboxd')).toBeInTheDocument();
    expect(within(card).queryByTitle('Note moyenne TMDB (indicatif)')).not.toBeInTheDocument();
  });

  it('puts the night above its chosen movie, the way back and sharing outside its card', async () => {
    serveNight();

    renderRecap();

    const nightTitle = await screen.findByRole('heading', {
      level: 1,
      name: 'Soirée du vendredi',
    });
    const card = screen.getByRole('region', { name: 'Le film de la soirée' });
    expect(
      nightTitle.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(within(card).getByRole('heading', { level: 2, name: 'Heat' })).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Retour' })).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Partager' })).not.toBeInTheDocument();
  });

  it('sends a visitor to account creation, then to the night creation', async () => {
    serveNight();
    renderRecap();
    await screen.findByRole('heading', { name: 'Soirée du vendredi' });

    expect(screen.getByRole('link', { name: 'Organisez la vôtre' })).toHaveAttribute(
      'href',
      `/register?returnTo=${encodeURIComponent('/new?from=recap')}`
    );
  });

  it('keeps the night itself out of reach of a visitor', async () => {
    serveNight();
    renderRecap();
    await screen.findByRole('heading', { name: 'Soirée du vendredi' });

    expect(screen.queryByRole('link', { name: 'Voir la soirée' })).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(NIGHT_SLUG);
  });

  it('gives a participant the way back to the night', async () => {
    serveNight({ myParticipantId: 'p-sofia' });
    renderRecap();
    await screen.findByRole('heading', { name: 'Soirée du vendredi' });

    expect(screen.getByRole('link', { name: 'Voir la soirée' })).toHaveAttribute(
      'href',
      `/e/${NIGHT_SLUG}`
    );
  });

  it('sends a signed-in reader straight to the night creation', async () => {
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
    serveNight();
    renderRecap();
    await screen.findByRole('heading', { name: 'Soirée du vendredi' });

    expect(await screen.findByRole('link', { name: 'Organisez la vôtre' })).toHaveAttribute(
      'href',
      '/new'
    );
  });

  it('lets a participant who has not rated jump to the rating of that movie, in their own scale', async () => {
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
    serveNight({ myParticipantId: 'p-sofia' });
    renderRecap();

    const card = await screen.findByRole('region', { name: 'Le film de la soirée' });
    const rate = await within(card).findByRole('link', { name: 'Noter' });
    expect(rate).toHaveAttribute('href', `/e/${NIGHT_SLUG}?rate=m-heat`);
    const rows = ratingRows(card);
    expect(rows[0]).toHaveTextContent('Vous');
    expect(within(card).getByText('Moyenne 8,7/10')).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('10/10');
    expect(rows[2]).toHaveTextContent('9/10');
  });

  it('names a night planned for a later day by its date, not by tonight', async () => {
    serveNight({
      isFinished: false,
      lifecycle: 'upcoming',
      date: '2035-06-03',
      ratings: { 'm-heat': [] },
    });

    renderRecap();

    const card = await screen.findByRole('region', { name: 'Le 3 juin 2035, vous regardez' });
    expect(within(card).getByText('Heat')).toBeInTheDocument();
  });

  it('offers to rate the movie already drawn while the night is underway', async () => {
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
    serveNight({ myParticipantId: 'p-sofia', isFinished: false, ratings: { 'm-heat': [] } });
    renderRecap();

    const card = await screen.findByRole('region', { name: 'Ce soir, vous regardez' });
    expect(await within(card).findByRole('link', { name: 'Noter' })).toHaveAttribute(
      'href',
      `/e/${NIGHT_SLUG}?rate=m-heat`
    );
  });

  it('waits for the night to start before offering to rate the movie already drawn', async () => {
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
    serveNight({
      myParticipantId: 'p-sofia',
      isFinished: false,
      lifecycle: 'upcoming',
      ratings: { 'm-heat': [] },
    });
    renderRecap();

    const card = await screen.findByRole('region', { name: 'Ce soir, vous regardez' });
    expect(within(card).getByText('Heat')).toBeInTheDocument();
    expect(within(card).queryByRole('link', { name: 'Noter' })).not.toBeInTheDocument();
    expect(
      within(card).queryByRole('region', { name: 'Les notes de la soirée' })
    ).not.toBeInTheDocument();
  });

  it('shows no rating action to a participant who already rated', async () => {
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
    serveNight({
      myParticipantId: 'p-sofia',
      ratings: { 'm-heat': [...RATED, { participantId: 'p-sofia', value: 6 }] },
    });
    renderRecap();

    const card = await screen.findByRole('region', { name: 'Le film de la soirée' });
    await within(card).findByText('Moyenne 8,0/10');
    expect(within(card).queryByRole('link', { name: 'Noter' })).not.toBeInTheDocument();
    expect(ratingRows(card)[0]).toHaveTextContent('6/10');
  });

  it('shows one card per chosen movie, in draw order, each with its own ratings', async () => {
    serveNight({
      winners: ['m-inception', 'm-heat'],
      ratings: { 'm-inception': [{ participantId: 'p-claire', value: 10 }], 'm-heat': [] },
    });
    renderRecap();

    const card = await screen.findByRole('region', { name: 'Les 2 films de la soirée' });
    const chips = within(
      within(card).getByRole('list', { name: 'Films de la soirée' })
    ).getAllByRole('button');
    expect(chips).toHaveLength(2);
    expect(chips[0]).toHaveAccessibleName(/^Inception/);
    expect(chips[1]).toHaveAccessibleName(/^Heat/);
    expect(within(card).getByText('Moyenne 5,0/5, 1 note')).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: /^Heat/ }));

    expect(within(card).getByRole('heading', { level: 2, name: 'Heat' })).toBeInTheDocument();
    expect(within(card).queryByText(/^Moyenne/)).not.toBeInTheDocument();
    expect(
      ratingRows(card).filter((row) => row.textContent?.includes('Pas encore noté'))
    ).toHaveLength(4);
  });

  it('shares the story of the night from the recap page', async () => {
    serveNight({
      winners: ['m-inception', 'm-heat'],
      ratings: { 'm-inception': [{ participantId: 'p-claire', value: 10 }], 'm-heat': [] },
    });
    renderRecap();

    await screen.findByRole('region', { name: 'Les 2 films de la soirée' });
    await userEvent.click(screen.getByRole('button', { name: 'Partager' }));

    const dialog = await screen.findByRole('dialog', { name: 'Partager le recap' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Story' }));

    const story = screen.getByRole('dialog', { name: 'Story' });
    expect(within(story).getByRole('radio', { name: 'Les films' })).toBeChecked();
    expect(within(story).getByRole('radio', { name: 'Un film' })).toBeInTheDocument();
    expect(within(story).getByRole('radio', { name: 'Les notes' })).toBeInTheDocument();
  });

  it('shares a movie drawn for a night still to come as the plan, not as a movie already seen', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    stubMatchMedia((query) => query.includes('max-width'));
    try {
      serveNight({ isFinished: false, ratings: { 'm-heat': [] } });
      renderRecap();

      await screen.findByRole('region', { name: 'Ce soir, vous regardez' });
      await userEvent.click(screen.getByRole('button', { name: 'Partager' }));
      const dialog = await screen.findByRole('dialog', { name: 'Partager le recap' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Partager' }));

      expect(share).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'Au programme de Soirée du vendredi\u00a0: Heat\u00a0!',
          url: expect.stringMatching(new RegExp(`/r/${slug}$`)),
        })
      );
    } finally {
      Reflect.deleteProperty(navigator, 'share');
      vi.unstubAllGlobals();
    }
  });

  it('waits for the movie when none is chosen yet', async () => {
    serveNight({ winners: [], isFinished: false });
    renderRecap();

    expect(await screen.findByText('Le film n’est pas encore choisi')).toBeInTheDocument();
    expect(screen.getByText(/arrive après la soirée/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Voir la soirée' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Organisez la vôtre' })).not.toBeInTheDocument();
  });

  it('says so when the night ended without a movie', async () => {
    serveNight({ winners: [], isFinished: true, myParticipantId: 'p-sofia' });
    renderRecap();

    expect(await screen.findByText('Terminée sans film')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir la soirée' })).toHaveAttribute(
      'href',
      `/e/${NIGHT_SLUG}`
    );
  });

  it('tells an unknown link apart and sends home', async () => {
    track.mockClear();
    server.use(
      http.get(`${TEST_API_V1}/recaps/${slug}`, () => apiErrorJson(404, 'event_not_found'))
    );
    renderRecap();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Recap introuvable' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à l’accueil' })).toHaveAttribute('href', '/');
    expect(document.title).toBe(pageTitle('Recap introuvable'));
    expect(track).not.toHaveBeenCalledWith('recap_viewed', expect.anything());
  });

  it('counts one view of a recap that shows a chosen movie', async () => {
    track.mockClear();
    serveNight();

    renderRecap();

    expect(await screen.findByRole('heading', { name: 'Soirée du vendredi' })).toBeInTheDocument();
    expect(track).toHaveBeenCalledExactlyOnceWith(
      'recap_viewed',
      { viewer: 'visitor', winners: 1 },
      { oncePerTab: `recap_viewed:${slug}` }
    );
  });

  it('counts the view of a signed-in reader as an account view', async () => {
    track.mockClear();
    setSessionHint();
    server.use(http.get(`${TEST_API_V1}/auth/me`, () => apiJson<'UserProfileResponse'>(ME)));
    serveNight();

    renderRecap();

    expect(await screen.findByRole('heading', { name: 'Soirée du vendredi' })).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(track).toHaveBeenCalledExactlyOnceWith(
        'recap_viewed',
        { viewer: 'account', winners: 1 },
        { oncePerTab: `recap_viewed:${slug}` }
      )
    );
  });

  it('offers to retry after a failure, and recovers', async () => {
    let failures = 1;
    server.use(
      http.get(`${TEST_API_V1}/recaps/${slug}`, () => {
        if (failures-- > 0) return apiErrorJson(500, 'internal_error');
        return apiJson<'NightRecapResponse'>(recapPayload({}));
      })
    );
    renderRecap();

    expect(await screen.findByText('Le recap n’a pas pu être chargé')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByRole('heading', { name: 'Soirée du vendredi' })).toBeInTheDocument();
  });

  it('speaks English when the locale says so', async () => {
    localStorage.setItem('moviepicker-locale', 'en');
    serveNight();
    renderRecap();

    expect(await screen.findByText('The night recap')).toBeInTheDocument();
    expect(screen.getByText(/Friday, 18 September 2026/)).toBeInTheDocument();
    expect(screen.getByText('12 movies proposed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Host your own' })).toBeInTheDocument();
  });
});
