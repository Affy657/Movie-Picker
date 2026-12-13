import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/shared/i18n';
import { createTestQueryClient, QueryClientWrapper } from '@/test-utils/queryWrapper';
import type { MovieData } from '@/shared/types/movie';
import type { MovieSearchItem } from '@/features/movies/api/moviesApi';
import ProposeMovieDialog from '@/features/events/components/ProposeMovieDialog';
import { fetchPersonCredits } from '@/features/events/api/peopleApi';
import styles from '@/features/events/components/ProposeMovieDialog.module.css';
import { removeVibrate, stubVibrate } from '@/test-utils/motion';

const api = vi.hoisted(() => ({
  searchMovies: vi.fn(),
  addMovieToEvent: vi.fn(),
  removeMovieFromEvent: vi.fn(),
  fetchMovieDetails: vi.fn(),
}));

vi.mock('@/features/movies/api/moviesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/movies/api/moviesApi')>()),
  searchMovies: api.searchMovies,
  fetchMovieDetails: api.fetchMovieDetails,
}));

vi.mock('@/features/events/api/eventMoviesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/events/api/eventMoviesApi')>()),
  addMovieToEvent: api.addMovieToEvent,
  removeMovieFromEvent: api.removeMovieFromEvent,
}));

const groupList = vi.hoisted(() => ({
  current: null as null | {
    groupId: string;
    groupName: string;
    role: 'owner' | 'member';
    items: Array<Record<string, unknown>>;
  },
}));

vi.mock('@/features/events/api/peopleApi', () => ({
  searchPeople: vi.fn(),
  fetchPersonCredits: vi.fn(),
}));

const groupAvailability = vi.hoisted(() => ({
  current: null as null | { partial: boolean; items: Array<Record<string, unknown>> },
}));

vi.mock('@/features/events/hooks/useGroupWatchlist', () => ({
  useGroupWatchlist: (groupId: string | undefined, { enabled = true } = {}) => ({
    data: enabled && groupId ? (groupList.current ?? undefined) : undefined,
  }),
  useGroupWatchlistAvailability: (groupId: string | undefined, { enabled = true } = {}) => ({
    data: enabled && groupId ? (groupAvailability.current ?? undefined) : undefined,
  }),
}));

vi.mock('@/features/auth/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { userId: 'u1', ratingScale: 'ten' }, isLoading: false }),
}));

vi.mock('@/shared/hooks/useAnalytics', () => ({
  useAnalytics: () => ({ track: vi.fn() }),
}));

vi.mock('@/features/movies/hooks/useWatchlist', () => ({
  useWatchlist: () => ({
    data: [
      {
        tmdbId: 1920,
        mediaType: 'tv',
        title: 'Twin Peaks',
        year: '1990',
        posterPath: null,
        voteAverage: 8.6,
        runtimeMinutes: null,
        createdAt: '2026-11-05T10:00:00Z',
      },
      {
        tmdbId: 501,
        mediaType: 'movie',
        title: 'Past Lives',
        year: '2023',
        posterPath: null,
        voteAverage: 7.8,
        runtimeMinutes: 106,
        createdAt: '2026-11-01T10:00:00Z',
      },
      {
        tmdbId: 502,
        mediaType: 'movie',
        title: 'Aftersun',
        year: '2022',
        posterPath: null,
        voteAverage: 7.7,
        runtimeMinutes: 102,
        createdAt: '2026-10-01T10:00:00Z',
      },
    ],
  }),
  useWatchlistAvailability: () => ({
    data: {
      partial: false,
      items: [
        {
          tmdbId: 501,
          mediaType: 'movie',
          tmdbWatchPageUrl: null,
          watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
        },
        { tmdbId: 502, mediaType: 'movie', tmdbWatchPageUrl: null, watchProviders: [] },
      ],
    },
  }),
}));

const DUNE: MovieSearchItem = {
  id: 438631,
  mediaType: 'movie',
  title: 'Dune',
  year: '2021',
  posterPath: null,
  voteAverage: 7.8,
  runtimeMinutes: 155,
  watchProviders: [{ providerId: 1899, name: 'Max', logoPath: null, type: 'flatrate' }],
  tmdbWatchPageUrl: null,
  genreIds: [],
};

const JAWS: MovieSearchItem = {
  id: 578,
  mediaType: 'movie',
  title: 'Les Dents de la mer',
  year: '1975',
  posterPath: null,
  voteAverage: 7.7,
  runtimeMinutes: 124,
  watchProviders: [],
  tmdbWatchPageUrl: null,
  genreIds: [],
};

const MARLEY: MovieSearchItem = { ...JAWS, id: 14306, title: 'Marley & moi', year: '2008' };

const DUNE_DETAILS = {
  tmdbId: 438631,
  title: 'Dune',
  overview: 'Paul Atreides suit sa famille sur Arrakis.',
  tagline: null,
  director: null,
  cast: [],
  runtimeMinutes: 155,
  genres: ['Science-fiction'],
  releaseDate: null,
  voteAverage: 7.8,
  posterPath: null,
  backdropPath: null,
  seasonCount: null,
  episodeCount: null,
  watchProviders: [],
  tmdbWatchPageUrl: null,
};

function movie(overrides: Partial<MovieData>): MovieData {
  return {
    id: 'm-x',
    eventId: 'e1',
    participantId: 'p-lea',
    tmdbId: 0,
    mediaType: 'movie',
    title: '',
    year: '',
    posterPath: null,
    proposerPseudo: 'Léa',
    score: 0,
    up: 0,
    down: 0,
    myVote: null,
    ...overrides,
  };
}

const NIGHT_MOVIES: MovieData[] = [
  movie({ id: 'm-jaws', tmdbId: 578, title: 'Les Dents de la mer', proposerPseudo: 'Léa' }),
  movie({
    id: 'm-marley',
    tmdbId: 14306,
    title: 'Marley & moi',
    participantId: 'p-me',
    proposerPseudo: 'Sofia',
  }),
  movie({ id: 'm-lambs', tmdbId: 274, title: 'Le Silence des agneaux', proposerPseudo: 'Théo' }),
];

function searchResponse(items: MovieSearchItem[]) {
  return {
    items,
    watchProvidersRegion: 'FR',
    disclaimer: '',
    tmdbAttributionUrl: 'https://www.themoviedb.org/',
  };
}

function renderDialog(
  overrides: Partial<Parameters<typeof ProposeMovieDialog>[0]> = {},
  client = createTestQueryClient()
) {
  const props = {
    open: true,
    onClose: vi.fn(),
    slug: 'cine-club',
    eventName: 'Ciné-club du mercredi',
    participant: { participantId: 'p-me', pseudo: 'Sofia' },
    movies: NIGHT_MOVIES,
    onChanged: vi.fn(),
    onVote: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
  const tree = () => (
    <MemoryRouter>
      <QueryClientWrapper client={client}>
        <LocaleProvider>
          <ProposeMovieDialog {...props} />
        </LocaleProvider>
      </QueryClientWrapper>
    </MemoryRouter>
  );
  const view = render(tree());
  return { ...props, rerender: () => view.rerender(tree()) };
}

async function search(user: ReturnType<typeof userEvent.setup>, term: string) {
  await user.type(screen.getByRole('searchbox', { name: 'Chercher un film' }), term);
}

function groupItem(
  tmdbId: number,
  title: string,
  addedBy: string,
  mediaType = 'movie',
  genreIds: number[] = []
) {
  return {
    tmdbId,
    mediaType,
    title,
    year: '2023',
    posterPath: null,
    voteAverage: 7.5,
    runtimeMinutes: 110,
    genreIds,
    isWatched: false,
    createdAt: '2026-11-20T10:00:00Z',
    addedBy: { userId: `id-${addedBy}`, handle: null, displayName: addedBy, avatarId: '' },
  };
}

const JEUDIS_LIST = {
  groupId: 'g1',
  groupName: 'Les jeudis ciné',
  role: 'member' as const,
  items: [
    groupItem(976573, 'Perfect Days', 'Sam'),
    groupItem(501, 'Past Lives', 'Léa'),
    groupItem(578, 'Les Dents de la mer', 'Léa'),
  ],
};

describe('ProposeMovieDialog', () => {
  beforeEach(() => {
    localStorage.clear();
    groupList.current = null;
    groupAvailability.current = null;
    api.searchMovies.mockReset();
    api.addMovieToEvent.mockReset();
    api.removeMovieFromEvent.mockReset();
    api.fetchMovieDetails.mockReset();
    api.addMovieToEvent.mockResolvedValue({ id: 'm-new' });
    api.removeMovieFromEvent.mockResolvedValue(undefined);
    api.searchMovies.mockImplementation((term: string) =>
      Promise.resolve(searchResponse(term.includes('dents') ? [JAWS, MARLEY] : [DUNE, MARLEY]))
    );
  });

  it('opens on the night it adds to, with how many movies are already in', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog', { name: 'Proposer un film' });
    expect(within(dialog).getByText('Ciné-club du mercredi')).toBeInTheDocument();
    expect(within(dialog).getByText('3 films proposés')).toBeInTheDocument();
  });

  it('lists my watchlist as rows before anything is typed, telling which ones stream', () => {
    renderDialog();

    const list = screen.getByRole('list', { name: 'Dans ma liste' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Past Lives');
    expect(rows[0]).toHaveTextContent('En streaming');
    expect(rows[1]).toHaveTextContent('Aftersun');
    expect(rows[1]).toHaveTextContent('Pas en streaming');
    expect(
      within(rows[0]!).getByRole('button', { name: 'Proposer «\u00a0Past Lives\u00a0»' })
    ).toBeEnabled();
  });

  it('only keeps the streaming movies of my watchlist once that filter is on', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('button', { name: 'En streaming' }));

    const rows = within(screen.getByRole('list', { name: 'Dans ma liste' })).getAllByRole(
      'listitem'
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Past Lives');
    expect(api.searchMovies).not.toHaveBeenCalled();
  });

  it('proposes a movie in one click, keeps the results and counts it at the bottom', async () => {
    const user = userEvent.setup();
    const vibrate = stubVibrate();
    const props = renderDialog();
    await search(user, 'dune');

    await user.click(await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' }));

    await waitFor(() =>
      expect(api.addMovieToEvent).toHaveBeenCalledWith(
        'cine-club',
        expect.objectContaining({ tmdbId: 438631, title: 'Dune', participantId: 'p-me' })
      )
    );
    expect(props.onChanged).toHaveBeenCalled();
    const results = screen.getByRole('list', { name: 'Résultats de la recherche' });
    const row = within(results).getAllByRole('listitem')[0]!;
    expect(row).toHaveTextContent('Proposé');
    expect(screen.getByText('« Dune » est proposé à la soirée.').tagName).toBe('OUTPUT');
    expect(screen.getByText('Vous avez proposé 1 film')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Terminé' })).toBeInTheDocument();
    expect(vibrate).toHaveBeenCalledWith([12, 60, 18]);
    removeVibrate();
  });

  it('leaves the refresh of the night to the page, which asks for it once', async () => {
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const user = userEvent.setup();
    const props = renderDialog({}, client);
    await search(user, 'dune');

    await user.click(await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' }));

    await waitFor(() => expect(props.onChanged).toHaveBeenCalledTimes(1));
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('takes a proposal back from the confirmation message', async () => {
    const user = userEvent.setup();
    const props = renderDialog();
    await search(user, 'dune');
    await user.click(await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' }));

    await user.click(await screen.findByRole('button', { name: 'Annuler' }));

    await waitFor(() =>
      expect(api.removeMovieFromEvent).toHaveBeenCalledWith('cine-club', 'm-new', 'p-me')
    );
    expect(props.onChanged).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Vous avez proposé 1 film')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' })
    ).toBeEnabled();
  });

  it('says who already proposed a movie and offers to vote for it instead', async () => {
    const user = userEvent.setup();
    const props = renderDialog();
    await search(user, 'dents');

    const results = await screen.findByRole('list', { name: 'Résultats de la recherche' });
    const jaws = within(results).getAllByRole('listitem')[0]!;
    expect(jaws).toHaveTextContent('Proposé par Léa');
    expect(within(jaws).queryByRole('button', { name: /^Proposer/ })).not.toBeInTheDocument();

    await user.click(
      within(jaws).getByRole('button', { name: 'Voter pour «\u00a0Les Dents de la mer\u00a0»' })
    );
    expect(props.onVote).toHaveBeenCalledWith('m-jaws', 1);

    const marley = within(results).getAllByRole('listitem')[1]!;
    expect(marley).toHaveTextContent('Proposé par vous');
    expect(within(marley).queryByRole('button', { name: /^(Proposer|Voter)/ })).toBeNull();
  });

  it('names nobody behind a movie already proposed in an anonymous night, and says mine stays anonymous', async () => {
    const user = userEvent.setup();
    renderDialog({
      anonymous: true,
      movies: [movie({ id: 'm-jaws', tmdbId: 578, participantId: '', proposerPseudo: '' })],
    });

    expect(screen.getByText('Votre proposition restera anonyme.')).toBeInTheDocument();
    await search(user, 'dents');

    const results = await screen.findByRole('list', { name: 'Résultats de la recherche' });
    const jaws = within(results).getAllByRole('listitem')[0]!;
    expect(jaws).toHaveTextContent('Déjà proposé');
    expect(jaws).not.toHaveTextContent('Proposé par');
  });

  it('opens a preview from the title and proposes with a word to convince', async () => {
    api.fetchMovieDetails.mockResolvedValue(DUNE_DETAILS);
    const user = userEvent.setup();
    renderDialog();
    await search(user, 'dune');

    await user.click(
      await screen.findByRole('button', { name: 'Voir la fiche de «\u00a0Dune\u00a0»' })
    );

    expect(
      await screen.findByText('Paul Atreides suit sa famille sur Arrakis.')
    ).toBeInTheDocument();
    const pitch = screen.getByLabelText(/Un mot pour convaincre/);
    expect(pitch).toHaveClass('input');
    await user.type(pitch, 'Le désert en grand écran');
    await user.click(screen.getByRole('button', { name: 'Proposer à la soirée' }));

    await waitFor(() =>
      expect(api.addMovieToEvent).toHaveBeenCalledWith(
        'cine-club',
        expect.objectContaining({ tmdbId: 438631, pitchNote: 'Le désert en grand écran' })
      )
    );
    expect(await screen.findByRole('list', { name: 'Résultats de la recherche' })).toBeVisible();
  });

  it('tells in the header and in the preview that a title is above the age limit of the night', async () => {
    api.fetchMovieDetails.mockResolvedValue({
      ...DUNE_DETAILS,
      contentWarnings: ['adult'],
      ageRating: 18,
    });
    const user = userEvent.setup();
    renderDialog({ maxAgeRating: 12 });

    expect(screen.getByText('Âge maximal : -12.')).toBeInTheDocument();
    await search(user, 'dune');
    await user.click(
      await screen.findByRole('button', { name: 'Voir la fiche de «\u00a0Dune\u00a0»' })
    );

    expect(
      await screen.findByText('Classé -18, au-dessus de l’âge maximal de la soirée.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Proposer à la soirée' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Avertissements' })).toHaveTextContent('18+');
  });

  it('lets a title rated up to the age limit be proposed', async () => {
    api.fetchMovieDetails.mockResolvedValue({ ...DUNE_DETAILS, ageRating: 12 });
    const user = userEvent.setup();
    renderDialog({ maxAgeRating: 12 });

    await search(user, 'dune');
    await user.click(
      await screen.findByRole('button', { name: 'Voir la fiche de «\u00a0Dune\u00a0»' })
    );

    expect(await screen.findByRole('button', { name: 'Proposer à la soirée' })).toBeVisible();
    expect(screen.queryByText(/au-dessus de l’âge maximal/)).not.toBeInTheDocument();
  });

  it('applies the imposed theme to the search and the suggestions, as filters nobody can remove', async () => {
    const user = userEvent.setup();
    const recentDrama = { genreIds: [18], yearFrom: 2023, yearTo: 2029, person: null };
    renderDialog({ imposedTheme: recentDrama });

    expect(screen.getByText('Drame')).toBeInTheDocument();
    expect(screen.getByText('De 2023 à 2029')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /retirer.*drame/i })).not.toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: 'Dans ma liste' })).getAllByRole(
      'listitem'
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Past Lives');

    api.searchMovies.mockResolvedValue(
      searchResponse([
        { ...DUNE, genreIds: [878], year: '2024' },
        { ...JAWS, title: 'Anatomie d’une chute', genreIds: [18, 53], year: '2023' },
      ])
    );
    await search(user, 'chute');

    await waitFor(() =>
      expect(api.searchMovies).toHaveBeenCalledWith(
        'chute',
        expect.objectContaining({
          filters: expect.objectContaining({ genreIds: [18], yearFrom: 2023, yearTo: 2029 }),
        })
      )
    );
    expect(await screen.findByText('Anatomie d’une chute')).toBeInTheDocument();
    expect(screen.queryByText('Dune')).not.toBeInTheDocument();
  });

  it('lists the films of the imposed person and keeps the search to them', async () => {
    const user = userEvent.setup();
    const thing = { ...DUNE, id: 1091, title: 'The Thing', year: '1982', genreIds: [27] };
    const halloween = { ...DUNE, id: 948, title: 'Halloween', year: '1978', genreIds: [27] };
    const series = {
      ...DUNE,
      id: 4194,
      mediaType: 'tv' as const,
      title: 'Body Bags',
      year: '1993',
      genreIds: [27],
    };
    vi.mocked(fetchPersonCredits).mockResolvedValue({
      person: {
        id: 11770,
        name: 'John Carpenter',
        profileUrl: null,
        directs: true,
        knownFor: null,
      },
      credits: [thing, halloween, series],
    });
    renderDialog({
      imposedTheme: {
        genreIds: [27],
        yearFrom: 1980,
        yearTo: 1989,
        person: {
          id: 11770,
          name: 'John Carpenter',
          profileUrl: null,
          directs: true,
          movieIds: [1091, 948],
          seriesIds: [4194],
        },
      },
    });

    expect(screen.getByText('John Carpenter')).toBeInTheDocument();
    const filmography = await screen.findByRole('list', { name: 'Filmographie de John Carpenter' });
    expect(within(filmography).getByText('The Thing')).toBeInTheDocument();
    expect(within(filmography).queryByText('Halloween')).not.toBeInTheDocument();
    expect(within(filmography).queryByText('Body Bags')).not.toBeInTheDocument();

    api.searchMovies.mockResolvedValue(
      searchResponse([{ ...DUNE, genreIds: [27], year: '1985' }, thing])
    );
    await search(user, 'thing');

    expect(await screen.findAllByText('The Thing')).not.toHaveLength(0);
    expect(screen.queryByText('Dune')).not.toBeInTheDocument();
  });

  it('keeps the films of the imposed person that fit the theme past the most popular ones', async () => {
    const outside = Array.from({ length: 30 }, (_, index) => ({
      ...DUNE,
      id: 5000 + index,
      title: `Récent ${index}`,
      year: '2015',
      genreIds: [27],
    }));
    const thing = { ...DUNE, id: 1091, title: 'The Thing', year: '1982', genreIds: [27] };
    vi.mocked(fetchPersonCredits).mockResolvedValue({
      person: {
        id: 11770,
        name: 'John Carpenter',
        profileUrl: null,
        directs: true,
        knownFor: null,
      },
      credits: [...outside, thing],
    });
    renderDialog({
      imposedTheme: {
        genreIds: [],
        yearFrom: 1980,
        yearTo: 1989,
        person: {
          id: 11770,
          name: 'John Carpenter',
          profileUrl: null,
          directs: true,
          movieIds: [...outside.map((item) => item.id), 1091],
          seriesIds: [],
        },
      },
    });

    const filmography = await screen.findByRole('list', { name: 'Filmographie de John Carpenter' });
    expect(within(filmography).getByText('The Thing')).toBeInTheDocument();
  });

  it('closes from the bottom button', async () => {
    const user = userEvent.setup();
    const props = renderDialog();

    await user.click(screen.getAllByRole('button', { name: 'Fermer' }).at(-1)!);

    expect(props.onClose).toHaveBeenCalled();
  });

  it('leaves the series of my watchlist out when the night only takes movies', () => {
    renderDialog();

    const list = screen.getByRole('list', { name: 'Dans ma liste' });
    expect(list).not.toHaveTextContent('Twin Peaks');
  });

  it('offers the series of my watchlist when the night takes them', () => {
    renderDialog({ allowSeries: true });

    const rows = within(screen.getByRole('list', { name: 'Dans ma liste' })).getAllByRole(
      'listitem'
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Twin Peaks');
  });

  it('keeps the confirmation zone mounted in the footer before it has anything to say', async () => {
    const user = userEvent.setup();
    renderDialog();
    const live = document.querySelector(`.${styles.footer} output`);
    expect(live).not.toBeNull();
    expect(live).toBeEmptyDOMElement();
    await search(user, 'dune');

    await user.click(await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' }));

    await waitFor(() => expect(live).toHaveTextContent('« Dune » est proposé à la soirée.'));
    expect(live).toBeInTheDocument();
  });

  it('shows a failed proposal in the footer, in place of the confirmation', async () => {
    api.addMovieToEvent.mockRejectedValueOnce(
      new Error('Limite de 3 proposition(s) par participant atteinte.')
    );
    const user = userEvent.setup();
    const vibrate = stubVibrate();
    renderDialog();
    await search(user, 'dune');

    await user.click(await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' }));

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Limite de 3 proposition(s) par participant atteinte.'
      )
    );
    expect(vibrate).toHaveBeenCalledWith([30, 50, 30]);
    removeVibrate();
    expect(screen.getByRole('alert').closest(`.${styles.footer}`)).not.toBeNull();
    expect(screen.queryByText(/est proposé à la soirée/)).not.toBeInTheDocument();
  });

  it('shows a failed undo in the footer', async () => {
    api.removeMovieFromEvent.mockRejectedValueOnce(new Error('Réseau indisponible'));
    const user = userEvent.setup();
    renderDialog();
    await search(user, 'dune');
    await user.click(await screen.findByRole('button', { name: 'Proposer «\u00a0Dune\u00a0»' }));

    await user.click(await screen.findByRole('button', { name: 'Annuler' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Réseau indisponible'));
    expect(screen.getByRole('alert').closest(`.${styles.footer}`)).not.toBeNull();
  });

  it('greys the proposals out once I reached the limit of the night', () => {
    renderDialog({ maxProposals: 1 });

    expect(
      screen.getByRole('button', { name: 'Proposer «\u00a0Past Lives\u00a0»' })
    ).toBeDisabled();
    expect(screen.getByText('Limite atteinte : 1 film proposé par personne')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Piocher/ })).toBeNull();
  });

  it('shows a vote in progress on its button, then a failed vote in the footer', async () => {
    let failVote: (reason: unknown) => void = () => undefined;
    const onVote = vi.fn(
      () =>
        new Promise<void>((_, reject) => {
          failVote = reject;
        })
    );
    const user = userEvent.setup();
    renderDialog({ onVote });
    await search(user, 'dents');
    const results = await screen.findByRole('list', { name: 'Résultats de la recherche' });
    const jaws = within(results).getAllByRole('listitem')[0]!;
    const vote = within(jaws).getByRole('button', {
      name: 'Voter pour «\u00a0Les Dents de la mer\u00a0»',
    });

    await user.click(vote);

    expect(vote).toHaveAttribute('aria-busy', 'true');
    failVote(new Error('La roue a déjà été lancée : les votes sont figés.'));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'La roue a déjà été lancée : les votes sont figés.'
      )
    );
    expect(screen.getByRole('alert').closest(`.${styles.footer}`)).not.toBeNull();
    expect(vote).not.toHaveAttribute('aria-busy');
  });

  it('names a vote I already cast like any vote and lets the pressed state tell it', async () => {
    const user = userEvent.setup();
    renderDialog({
      movies: [
        movie({ id: 'm-jaws', tmdbId: 578, title: 'Les Dents de la mer', myVote: 1 }),
        ...NIGHT_MOVIES.slice(1),
      ],
    });
    await search(user, 'dents');
    const results = await screen.findByRole('list', { name: 'Résultats de la recherche' });
    const jaws = within(results).getAllByRole('listitem')[0]!;

    const vote = within(jaws).getByRole('button', {
      name: 'Voter pour «\u00a0Les Dents de la mer\u00a0»',
    });
    expect(vote).toHaveAttribute('aria-pressed', 'true');
    expect(vote).toHaveTextContent('Voté');
  });

  it('takes the streaming offers of the preview from the movie details when the search did not look them up', async () => {
    let answerDetails: (details: unknown) => void = () => undefined;
    api.fetchMovieDetails.mockImplementation(
      () =>
        new Promise((resolve) => {
          answerDetails = resolve;
        })
    );
    api.searchMovies.mockResolvedValue(searchResponse([{ ...DUNE, watchProviders: null }]));
    const user = userEvent.setup();
    renderDialog();
    await search(user, 'dune');

    await user.click(
      await screen.findByRole('button', { name: 'Voir la fiche de «\u00a0Dune\u00a0»' })
    );

    expect(screen.queryByText('Pas en streaming pour l’instant.')).not.toBeInTheDocument();
    answerDetails({
      ...DUNE_DETAILS,
      watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
    });
    expect(await screen.findByRole('img', { name: /Netflix/ })).toBeInTheDocument();
    expect(screen.queryByText('Pas en streaming pour l’instant.')).not.toBeInTheDocument();
  });

  it('opens the preview at its top with the focus on its title, and comes back where I was', async () => {
    api.fetchMovieDetails.mockResolvedValue(DUNE_DETAILS);
    const user = userEvent.setup();
    renderDialog();
    await search(user, 'dune');
    const scroller = document.querySelector<HTMLElement>(`.${styles.body}`)!.parentElement!;
    const opener = await screen.findByRole('button', {
      name: 'Voir la fiche de «\u00a0Dune\u00a0»',
    });
    scroller.scrollTop = 240;

    await user.click(opener);

    expect(await screen.findByRole('heading', { name: 'Dune' })).toHaveFocus();
    expect(scroller.scrollTop).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Retour' }));

    expect(scroller.scrollTop).toBe(240);
    expect(opener).toHaveFocus();
  });

  describe('in a night of a group', () => {
    const HORROR_LIST = {
      ...JEUDIS_LIST,
      items: [
        groupItem(976573, 'Perfect Days', 'Sam', 'movie', [18]),
        groupItem(948, 'Halloween', 'Léa', 'movie', [27]),
        groupItem(1091, 'The Thing', 'Sam', 'movie', [27]),
        groupItem(578, 'Les Dents de la mer', 'Léa', 'movie', [27]),
      ],
    };

    function footer() {
      return within(document.querySelector<HTMLElement>(`.${styles.footer}`)!);
    }

    async function pickGenre(user: ReturnType<typeof userEvent.setup>, genre: string) {
      await user.click(screen.getByRole('button', { name: 'Genre' }));
      await user.click(screen.getByRole('button', { name: genre }));
    }

    it('shows the list of the group in a first tab, with who added each film, and my own list in a second', async () => {
      groupList.current = JEUDIS_LIST;
      const user = userEvent.setup();
      renderDialog({ groupId: 'g1' });

      const groupTab = screen.getByRole('tab', { name: /À voir ensemble/ });
      expect(groupTab).toHaveAttribute('aria-selected', 'true');
      expect(groupTab).toHaveTextContent('3');
      const list = screen.getByRole('list', { name: 'À voir ensemble, Les jeudis ciné' });
      expect(within(list).getByText('Perfect Days').closest('li')).toHaveTextContent(
        'Ajouté par Sam'
      );
      expect(within(list).getByText('Les Dents de la mer').closest('li')).toHaveTextContent(
        'Proposé par Léa'
      );

      await user.click(screen.getByRole('tab', { name: /Ma liste/ }));

      const mine = screen.getByRole('list', { name: 'Dans ma liste' });
      expect(within(mine).queryByText('Past Lives')).toBeNull();
      expect(within(mine).getByText('Aftersun')).toBeInTheDocument();
    });

    it('draws from the bottom of the window among the films the filters leave, never one already in the night', async () => {
      groupList.current = HORROR_LIST;
      const user = userEvent.setup();
      const props = renderDialog({ groupId: 'g1' });
      expect(footer().getByRole('button', { name: 'Piocher parmi 3 films' })).toBeEnabled();

      await pickGenre(user, 'Horreur');
      expect(screen.getByRole('tab', { name: /À voir ensemble/ })).toHaveTextContent('3');
      await user.click(footer().getByRole('button', { name: 'Piocher parmi 2 films' }));

      const first = await screen.findByRole('heading', { level: 3 });
      expect(['Halloween', 'The Thing']).toContain(first.textContent);
      expect(screen.getByText('Pioché parmi 2 films')).toBeInTheDocument();
      expect(screen.getByText('Sélection : Horreur')).toBeInTheDocument();
      expect(footer().queryByRole('button', { name: /^Piocher/ })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Piocher un autre' }));
      await waitFor(() =>
        expect(screen.getByRole('heading', { level: 3 }).textContent).not.toBe(first.textContent)
      );
      expect(['Halloween', 'The Thing']).toContain(
        screen.getByRole('heading', { level: 3 }).textContent
      );

      await user.click(screen.getByRole('button', { name: 'Proposer à la soirée' }));

      await waitFor(() => expect(api.addMovieToEvent).toHaveBeenCalledTimes(1));
      expect(props.onChanged).toHaveBeenCalled();
    });

    it('names the only film left to draw', async () => {
      groupList.current = HORROR_LIST;
      const user = userEvent.setup();
      renderDialog({ groupId: 'g1' });

      await pickGenre(user, 'Drame');
      await user.click(footer().getByRole('button', { name: 'Piocher le seul film possible' }));

      expect(await screen.findByRole('heading', { level: 3 })).toHaveTextContent('Perfect Days');
      expect(screen.queryByRole('button', { name: 'Piocher un autre' })).toBeNull();
    });

    it('says when the filters leave no film of the list, and clears them from there', async () => {
      groupList.current = HORROR_LIST;
      const user = userEvent.setup();
      renderDialog({ groupId: 'g1' });

      await pickGenre(user, 'Western');

      expect(
        screen.getByText('Aucun film de la liste ne correspond aux filtres.')
      ).toBeInTheDocument();
      expect(footer().queryByRole('button', { name: /^Piocher/ })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Effacer les filtres' }));

      expect(
        within(screen.getByRole('list', { name: 'À voir ensemble, Les jeudis ciné' })).getAllByRole(
          'listitem'
        )
      ).toHaveLength(4);
    });

    it('keeps only the films of the group that stream once that filter is on', async () => {
      groupList.current = JEUDIS_LIST;
      groupAvailability.current = {
        partial: false,
        items: [
          {
            tmdbId: 976573,
            mediaType: 'movie',
            tmdbWatchPageUrl: null,
            voteAverage: 7.5,
            runtimeMinutes: 124,
            watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
          },
          {
            tmdbId: 501,
            mediaType: 'movie',
            tmdbWatchPageUrl: null,
            voteAverage: 7.8,
            runtimeMinutes: 106,
            watchProviders: [],
          },
        ],
      };
      const user = userEvent.setup();
      renderDialog({ groupId: 'g1' });

      await user.click(screen.getByRole('button', { name: 'En streaming' }));

      const list = screen.getByRole('list', { name: 'À voir ensemble, Les jeudis ciné' });
      expect(within(list).getByText('Perfect Days')).toBeInTheDocument();
      expect(within(list).queryByText('Past Lives')).toBeNull();
      expect(footer().getByRole('button', { name: 'Piocher le seul film possible' })).toBeEnabled();
    });

    it('hides the draw while a title is typed', async () => {
      groupList.current = JEUDIS_LIST;
      const user = userEvent.setup();
      renderDialog({ groupId: 'g1' });

      await search(user, 'dune');

      expect(await screen.findByText('Dune')).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: /À voir ensemble/ })).toBeNull();
      expect(footer().queryByRole('button', { name: /^Piocher/ })).toBeNull();
    });

    it('leaves out a list the imposed theme empties, rather than an empty tab', () => {
      groupList.current = JEUDIS_LIST;
      renderDialog({
        groupId: 'g1',
        imposedTheme: { genreIds: [], yearFrom: 2023, yearTo: 2029, person: null },
      });

      expect(screen.queryByRole('tab')).toBeNull();
      expect(
        screen.getByRole('heading', { name: 'À voir ensemble, Les jeudis ciné' })
      ).toBeVisible();
    });

    it('keeps drawing in the list it drew from when the list of the group arrives late', async () => {
      const user = userEvent.setup();
      const view = renderDialog({ groupId: 'g1' });
      await user.click(footer().getByRole('button', { name: 'Piocher parmi 2 films' }));
      expect(await screen.findByText('Pioché parmi 2 films')).toBeInTheDocument();

      groupList.current = JEUDIS_LIST;
      view.rerender();
      await user.click(screen.getByRole('button', { name: 'Retour' }));

      expect(screen.getByRole('tab', { name: /Ma liste/ })).toHaveAttribute(
        'aria-selected',
        'true'
      );
    });

    it('names the list again when a search finds nothing and falls back on it', async () => {
      groupList.current = JEUDIS_LIST;
      api.searchMovies.mockResolvedValue(searchResponse([]));
      const user = userEvent.setup();
      renderDialog({ groupId: 'g1' });

      await search(user, 'zzzz');

      const heading = await screen.findByRole('heading', {
        name: 'À voir ensemble, Les jeudis ciné',
      });
      expect(heading).not.toHaveClass('visually-hidden');
    });

    it('says there is nothing left to draw once every film of the list is in the night', () => {
      groupList.current = {
        ...JEUDIS_LIST,
        items: [
          groupItem(578, 'Les Dents de la mer', 'Léa'),
          groupItem(1399, 'Game of Thrones', 'Sam', 'tv'),
        ],
      };
      renderDialog({ groupId: 'g1' });

      expect(footer().queryByRole('button', { name: /^Piocher/ })).toBeNull();
      expect(footer().getByText('Tout est déjà proposé')).toBeInTheDocument();
      expect(screen.queryByText('Game of Thrones')).toBeNull();
    });

    it('draws in my own list, without tabs, in a night outside any group', async () => {
      groupList.current = JEUDIS_LIST;
      const user = userEvent.setup();
      renderDialog();

      expect(screen.queryByRole('tab')).toBeNull();
      expect(screen.queryByRole('list', { name: /à voir ensemble/i })).toBeNull();
      await user.click(footer().getByRole('button', { name: 'Piocher parmi 2 films' }));

      expect(['Past Lives', 'Aftersun']).toContain(
        (await screen.findByRole('heading', { level: 3 })).textContent
      );
    });
  });
});
