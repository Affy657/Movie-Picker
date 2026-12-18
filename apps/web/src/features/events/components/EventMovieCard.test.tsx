import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { server } from '@/mocks/server';
import { TEST_API_V1 } from '@/mocks/handlers';
import MovieList from '@/features/events/components/MovieList';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { LocaleProvider } from '@/shared/i18n';
import type { MovieData } from '@/shared/types/movie';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import {
  removeVibrate,
  restoreElementAnimate,
  stubElementAnimate,
  stubVibrate,
} from '@/test-utils/motion';
import { QueryClientWrapper } from '@/test-utils/queryWrapper';
import { reactToMovie } from '@/features/events/api/eventMoviesApi';

vi.mock('@/features/events/api/eventMoviesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/events/api/eventMoviesApi')>()),
  reactToMovie: vi.fn(),
}));

const inception: MovieData = {
  id: 'm1',
  eventId: 'e1',
  participantId: 'p1',
  tmdbId: 1,
  title: 'Inception',
  year: '2010',
  posterPath: null,
  proposerPseudo: 'Alice',
  score: 2,
  up: 3,
  down: 1,
};

function renderCard(movie: Partial<MovieData> = {}, props: Record<string, unknown> = {}) {
  const onVote = vi.fn().mockResolvedValue(undefined);
  render(
    <MemoryRouter>
      <QueryClientWrapper>
        <LocaleProvider>
          <MovieList
            movies={[{ ...inception, ...movie }]}
            slug="s"
            participantId="p2"
            participantPseudo="Bob"
            isFinished={false}
            onVote={onVote}
            onRemove={vi.fn()}
            refresh={vi.fn()}
            onActionError={vi.fn()}
            isMobile={false}
            viewMode="grid"
            {...props}
          />
        </LocaleProvider>
      </QueryClientWrapper>
    </MemoryRouter>
  );
  return { onVote, card: screen.getAllByRole('listitem')[0]! };
}

const field = (card: HTMLElement, label: string) =>
  within(card).getByText(label).closest('div') as HTMLElement;

describe('EventMovieCard, the film sheet', () => {
  it('names its fields: proposer, score and who has seen it', () => {
    const { card } = renderCard({ seenByPseudos: [] });

    expect(within(field(card, 'Proposé par')).getByText('Alice')).toBeInTheDocument();
    expect(within(field(card, 'Score')).getByText('+2')).toBeInTheDocument();
    expect(within(field(card, 'Déjà vu')).getByText('Personne')).toBeInTheDocument();
  });

  it('names nobody as the proposer of a film proposed anonymously', () => {
    const { card } = renderCard({ proposerPseudo: '', participantId: '', seenByPseudos: [] });

    const proposer = field(card, 'Proposé par');
    expect(within(proposer).getByText('Anonyme')).toBeInTheDocument();
    expect(within(proposer).queryByRole('link')).not.toBeInTheDocument();
  });

  it('lists everyone who has seen the film, me included', () => {
    const { card } = renderCard({ seenByPseudos: ['Bob', 'Alice'] });

    expect(within(field(card, 'Déjà vu')).getByText('Déjà vu par Bob, Alice')).toBeInTheDocument();
  });

  it('draws the frame of the proposer and of the people who have seen it', () => {
    const { card } = renderCard(
      { seenByPseudos: ['Bob'] },
      {
        participantAvatars: { p1: { avatarId: 'sheriff', frame: 'flame' } },
        participantAvatarsByPseudo: { Bob: { avatarId: 'witch', frame: 'filmGold' } },
      }
    );

    expect(field(card, 'Proposé par').querySelector('[data-frame]')).toHaveAttribute(
      'data-frame',
      'flame'
    );
    expect(field(card, 'Déjà vu').querySelector('[data-frame]')).toHaveAttribute(
      'data-frame',
      'filmGold'
    );
  });

  it('writes For and Against in framed vote buttons and fills my vote', async () => {
    const { card, onVote } = renderCard({ myVote: 1 });

    const voteFor = within(card).getByRole('button', { name: /retirer mon vote pour/i });
    expect(voteFor).toHaveTextContent('Pour3');
    expect(voteFor).toHaveAttribute('aria-pressed', 'true');
    const voteAgainst = within(card).getByRole('button', { name: /^Voter contre Inception,/ });
    expect(voteAgainst).toHaveTextContent('Contre1');

    await userEvent.click(voteAgainst);
    expect(onVote).toHaveBeenCalledWith('m1', -1);
  });

  it('reads the vote count with the name of each vote button', () => {
    const { card } = renderCard({ myVote: 1, up: 3, down: 1 });

    expect(
      within(card).getByRole('button', {
        name: 'Retirer mon vote pour «\u00a0Inception\u00a0», 3 votes',
      })
    ).toBeInTheDocument();
    expect(
      within(card).getByRole('button', { name: 'Voter contre Inception, 1 vote' })
    ).toBeInTheDocument();
  });

  it('bounces the icon and taps the phone when I vote', async () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const vibrate = stubVibrate();
    const { card } = renderCard();

    await userEvent.click(within(card).getByRole('button', { name: /^Voter pour Inception,/ }));

    expect(vibrate).toHaveBeenCalledWith(10);
    const bounced = animate.mock.contexts[0] as Element;
    expect(bounced.tagName.toLowerCase()).toBe('svg');
    expect(animate.mock.calls[0]?.[0]).toContainEqual({ transform: 'scale(1.12)' });
    restoreElementAnimate();
    removeVibrate();
    vi.unstubAllGlobals();
  });

  it('keeps only the icon and the count when the bar is too narrow for the words', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly callback: ResizeObserverCallback) {}
        observe() {
          this.callback(
            [{ contentRect: { width: 260 } } as ResizeObserverEntry],
            this as unknown as ResizeObserver
          );
        }
        disconnect() {}
      }
    );
    const { card } = renderCard();

    expect(within(card).getByRole('button', { name: /^Voter pour Inception,/ })).toHaveTextContent(
      /^3$/
    );
    vi.unstubAllGlobals();
  });

  it('toggles my seen mark from an eye button without text', () => {
    const { card } = renderCard();

    const eye = within(card).getByRole('button', {
      name: 'Marquer «\u00a0déjà vu\u00a0» pour Inception',
    });
    expect(eye).toHaveAttribute('aria-pressed', 'false');
    expect(eye).toHaveTextContent('');
  });

  it('taps the phone when I tap the eye', async () => {
    const vibrate = stubVibrate();
    server.use(
      http.post(
        `${TEST_API_V1}/events/:slug/movies/:id/seen`,
        () => new Promise<never>(() => undefined)
      )
    );
    const { card } = renderCard();

    await userEvent.click(
      within(card).getByRole('button', { name: 'Marquer «\u00a0déjà vu\u00a0» pour Inception' })
    );

    expect(vibrate).toHaveBeenCalledWith(10);
    removeVibrate();
  });

  it('flags my seen mark set from my watched films with a dot and says why', () => {
    const { card } = renderCard({ seenByPseudos: ['Bob'], mySeenAutomatic: true });

    const eye = within(card).getByRole('button', {
      name: /^Retirer «.déjà vu.» pour Inception, posé d’après vos films vus$/,
    });
    expect(eye).toHaveAttribute('aria-pressed', 'true');
    expect(eye).toHaveAttribute('title', 'Déjà vu, d’après vos films vus');
    expect(within(eye).getByTestId('seen-automatic-dot')).toBeInTheDocument();
  });

  it('shows no dot on a seen mark I set by hand', () => {
    const { card } = renderCard({ seenByPseudos: ['Bob'], mySeenAutomatic: false });

    const eye = within(card).getByRole('button', { name: /^Retirer «.déjà vu.» pour Inception$/ });
    expect(within(eye).queryByTestId('seen-automatic-dot')).not.toBeInTheDocument();
  });

  it('flags the automatic seen mark in the list view too', () => {
    const { card } = renderCard(
      { seenByPseudos: ['Bob'], mySeenAutomatic: true },
      { viewMode: 'list' }
    );

    const eye = within(card).getByRole('button', { name: /posé d’après vos films vus$/ });
    expect(within(eye).getByTestId('seen-automatic-dot')).toBeInTheDocument();
  });

  it('reserves no room for the note when there is none', () => {
    const { card } = renderCard({ pitchNote: null });

    expect(within(card).queryByTestId('movie-card-note')).not.toBeInTheDocument();
  });

  it('keeps the note zone when the film has a note', () => {
    const { card } = renderCard({ pitchNote: 'Un casse dans les rêves' });

    expect(within(card).getByTestId('movie-card-note')).toHaveTextContent(
      'Un casse dans les rêves'
    );
  });

  it('sets the quote of the note at the size of its text', () => {
    const { card } = renderCard({ pitchNote: 'Un casse dans les rêves' });

    const quote = within(card).getByTestId('movie-card-note').querySelector('svg');
    expect(quote).toHaveAttribute('width', String(ICON_SIZE.xs));
  });

  it('shows the vote error in place of the note, with a retry', async () => {
    const onRetryVote = vi.fn();
    const { card } = renderCard(
      { pitchNote: 'Un casse dans les rêves' },
      { voteErrors: { m1: { message: 'Votre vote n’a pas été enregistré.' } }, onRetryVote }
    );

    expect(within(card).getByRole('alert')).toHaveTextContent('Votre vote n’a pas été enregistré.');
    expect(within(card).queryByText('Un casse dans les rêves')).not.toBeInTheDocument();
    await userEvent.click(
      within(card).getByRole('button', { name: 'Réessayer le vote pour Inception' })
    );
    expect(onRetryVote).toHaveBeenCalledWith('m1');
  });

  it('shows the counts without buttons once the night is over', () => {
    const { card } = renderCard({}, { isFinished: true });

    expect(within(card).queryByRole('button', { name: /voter/i })).not.toBeInTheDocument();
    expect(within(card).getByRole('img', { name: /3.*1/ })).toBeInTheDocument();
  });

  it('shows the content warnings of the film on its card', () => {
    const { card } = renderCard({ contentWarnings: ['violence', 'adult'] });

    const warnings = within(card).getByRole('list', { name: 'Avertissements' });
    expect(
      within(warnings)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['18+', 'Violence']);
  });

  it('shows the content warnings in a row of the list view', () => {
    const { card } = renderCard({ contentWarnings: ['horror'] }, { viewMode: 'list' });

    expect(within(card).getByRole('list', { name: 'Avertissements' })).toHaveTextContent('Horreur');
  });

  it('says that the age limit keeps a film out of the draw, with its rating', () => {
    const hidden = {
      contentWarnings: ['violence' as const],
      ageRating: 16,
      excludedFromWheel: true,
      aboveAgeLimit: true,
    };
    const { card } = renderCard(hidden);

    expect(
      within(card).getByText('Hors tirage : classé -16, au-dessus de l’âge maximal')
    ).toBeInTheDocument();
    expect(within(card).getByText('-16')).toBeInTheDocument();
    expect(within(card).queryByText('Film exclu du tirage')).not.toBeInTheDocument();
  });

  it('says that the imposed theme keeps a film out of the draw', () => {
    const { card } = renderCard({ excludedFromWheel: true, offTheme: true });

    expect(within(card).getByText('Hors thème')).toBeInTheDocument();
    expect(
      within(card).getByText('Hors tirage : hors du thème imposé par l’hôte')
    ).toBeInTheDocument();
    expect(within(card).queryByText('Film exclu du tirage')).not.toBeInTheDocument();
  });

  it('keeps its menu on a touch screen, where the poster alone opens the film', () => {
    const { card } = renderCard();

    expect(within(card).getByRole('button', { name: /plus d’actions/i })).toBeInTheDocument();
  });

  it('shows cards on a phone, whatever the chosen view', () => {
    renderCard({}, { isMobile: true, viewMode: 'list' });

    expect(screen.getByText('Proposé par')).toBeInTheDocument();
  });
});

describe('EventMovieCard, the reactions', () => {
  const reacted: Partial<MovieData> = {
    reactions: [{ reaction: 'fire', count: 2, pseudos: ['Alice', 'Bob'], mine: true }],
  };

  it('shows nothing more than the react button while nobody has reacted', () => {
    const { card } = renderCard();

    expect(within(card).queryByRole('list', { name: 'Réactions à Inception' })).toBeNull();
    expect(within(card).getByRole('button', { name: 'Réagir à Inception' })).toBeInTheDocument();
  });

  it('shows my reaction pressed on its pill', () => {
    const { card } = renderCard(reacted);

    const pill = within(card).getByRole('button', { name: 'Trop envie\u00a0: Alice et vous' });
    expect(pill).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the reactions readable for a visitor who has not joined', () => {
    const { card } = renderCard(
      { reactions: [{ reaction: 'fire', count: 2, pseudos: ['Alice', 'Bob'], mine: false }] },
      { participantId: null, participantPseudo: null }
    );

    expect(
      within(card).getByRole('img', { name: 'Trop envie\u00a0: Alice et Bob' })
    ).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Réagir à Inception' })).toBeNull();
  });

  it('freezes the reactions once the night is over', () => {
    const { card } = renderCard(reacted, { isFinished: true });

    expect(
      within(card).getByRole('img', { name: 'Trop envie\u00a0: Alice et vous' })
    ).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: 'Réagir à Inception' })).toBeNull();
  });

  it('moves the react button next to the reactions when the bar is too narrow for it', () => {
    const notify: ((entries: { contentRect: { width: number } }[]) => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: (entries: { contentRect: { width: number } }[]) => void) {
          notify.push(callback);
        }
        observe() {}
        disconnect() {}
      }
    );
    try {
      const { card } = renderCard(reacted);
      act(() => notify.forEach((n) => n([{ contentRect: { width: 250 } }])));

      const react = within(card).getByRole('button', { name: 'Réagir à Inception' });
      const pill = within(card).getByRole('button', { name: 'Trop envie\u00a0: Alice et vous' });
      expect(react.parentElement).toBe(pill.closest('ul')?.parentElement);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('says on the card when a reaction was not saved, and retries it', async () => {
    const user = userEvent.setup();
    vi.mocked(reactToMovie).mockRejectedValueOnce(new Error('offline')).mockResolvedValue();
    const { card } = renderCard();

    await user.click(within(card).getByRole('button', { name: 'Réagir à Inception' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Drôle' }));

    expect(await within(card).findByRole('alert')).toHaveTextContent('Réaction non enregistrée.');
    await user.click(
      within(card).getByRole('button', { name: 'Réessayer la réaction sur Inception' })
    );
    expect(reactToMovie).toHaveBeenCalledTimes(2);
    expect(within(card).queryByRole('alert')).toBeNull();
  });
});
