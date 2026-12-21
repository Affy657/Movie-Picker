import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import EventWinnerSummary, {
  type WinnerRatingContext,
} from '@/features/events/pages/event-detail/EventWinnerSummary';
import { LocaleProvider } from '@/shared/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { queryKeys } from '@/shared/hooks/queryKeys';
import type { MovieData } from '@/shared/types/movie';

const reader = vi.hoisted(() => ({ scale: 'five' as 'five' | 'ten' }));

vi.mock('@/features/auth/contexts/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/auth/contexts/AuthContext')>()),
  useRatingScale: () => reader.scale,
}));

vi.mock('@/features/movies/components/TriggerWarnings', () => ({
  default: ({ tmdbId, mediaType }: { tmdbId: number; mediaType: string }) => (
    <div data-testid="trigger-warnings">{`${tmdbId} ${mediaType}`}</div>
  ),
}));

const participants = [
  { id: 'p1', pseudo: 'Alice', avatarId: 'alpha' },
  { id: 'p2', pseudo: 'Bob', avatarId: 'beta' },
  { id: 'p3', pseudo: 'Chloé', avatarId: 'gamma' },
];

function ratingContext(overrides: Partial<WinnerRatingContext> = {}): WinnerRatingContext {
  return {
    scale: 'five',
    participants,
    currentParticipantId: 'p1',
    error: null,
    onSave: vi.fn().mockResolvedValue(true),
    onClear: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

function movie(overrides: Partial<MovieData>): MovieData {
  return {
    id: 'm1',
    eventId: 'evt1',
    participantId: 'p1',
    tmdbId: 1,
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
    ...overrides,
  };
}

function renderSummary(ui: React.ReactElement) {
  return render(
    <LocaleProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </LocaleProvider>
  );
}

describe('EventWinnerSummary', () => {
  beforeEach(() => {
    reader.scale = 'five';
    localStorage.setItem('moviepicker-locale', 'fr');
  });

  it('keeps a failed rating in view once the sheet is closed', () => {
    renderSummary(
      <EventWinnerSummary
        winners={[movie({})]}
        isFinished
        rating={ratingContext({ error: 'Votre note n’a pas été enregistrée. Réessayez.' })}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Votre note n’a pas été enregistrée. Réessayez.'
    );
  });

  it('leaves the error of a rating to the sheet while the sheet is open', async () => {
    const user = userEvent.setup();
    renderSummary(
      <EventWinnerSummary
        winners={[movie({})]}
        isFinished
        rating={ratingContext({ error: 'Votre note n’a pas été enregistrée. Réessayez.' })}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Donner la première note' }));

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders nothing without a winner', () => {
    const { container } = renderSummary(<EventWinnerSummary winners={[]} isFinished />);
    expect(container).toBeEmptyDOMElement();
  });

  it('presents the single movie of a finished night with its facts and proposer', () => {
    renderSummary(<EventWinnerSummary winners={[movie({})]} isFinished />);
    expect(screen.getByText('Le film de la soirée')).toBeInTheDocument();
    expect(screen.getByText('Matrix')).toBeInTheDocument();
    expect(screen.getByText('1999')).toBeInTheDocument();
    expect(screen.getByText('2h16')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
  });

  it('shows the trigger warnings of the drawn film', () => {
    renderSummary(
      <EventWinnerSummary winners={[movie({ tmdbId: 7, mediaType: 'tv' })]} isFinished={false} />
    );

    expect(screen.getByTestId('trigger-warnings')).toHaveTextContent('7 tv');
  });

  it('gives the TMDB rating of the movie next to its year and runtime, on the reader scale', () => {
    reader.scale = 'ten';
    renderSummary(
      <EventWinnerSummary
        winners={[movie({ voteAverage: 7.6 })]}
        isFinished={false}
        rating={ratingContext({ scale: 'ten' })}
      />
    );
    const card = screen.getByRole('region', { name: 'Ce soir, vous regardez' });
    expect(within(card).getByTitle('Note moyenne TMDB (indicatif)')).toHaveTextContent('7,6/10');
    expect(within(card).getByTitle('Durée du film')).toHaveTextContent('2h16');
  });

  it('gives the Letterboxd rating of the movie when the night shows Letterboxd ratings', () => {
    reader.scale = 'ten';
    const client = new QueryClient();
    client.setQueryData(queryKeys.movies.letterboxdRating(42), {
      average: 3.9,
      count: 1000,
      url: 'https://letterboxd.com/film/the-matrix/',
    });
    render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <EventWinnerSummary
              winners={[movie({ tmdbId: 42, voteAverage: 7.6 })]}
              isFinished={false}
              rating={ratingContext({ scale: 'ten' })}
              letterboxdRatings
            />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>
    );
    const card = screen.getByRole('region', { name: 'Ce soir, vous regardez' });

    expect(within(card).getByTitle('Note moyenne Letterboxd')).toHaveTextContent('7,8/10');
    expect(within(card).queryByTitle('Note moyenne TMDB (indicatif)')).not.toBeInTheDocument();
  });

  it('shows where to stream the drawn movie', () => {
    renderSummary(
      <EventWinnerSummary
        winners={[
          movie({
            watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
          }),
        ]}
        isFinished={false}
      />
    );
    const card = screen.getByRole('region', { name: 'Ce soir, vous regardez' });
    expect(within(card).getByLabelText('Offres de visionnage indicatives')).toBeInTheDocument();
    expect(within(card).getByText('Netflix')).toBeInTheDocument();
  });

  it('follows the selected movie for the streaming platforms of a night with several winners', async () => {
    const user = userEvent.setup();
    renderSummary(
      <EventWinnerSummary
        winners={[
          movie({
            id: 'm1',
            title: 'Matrix',
            watchProviders: [{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }],
          }),
          movie({
            id: 'm2',
            title: 'Heat',
            watchProviders: [
              { providerId: 337, name: 'Disney Plus', logoPath: null, type: 'flatrate' },
            ],
          }),
        ]}
        isFinished={false}
      />
    );
    expect(screen.getByText('Netflix')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Heat/ }));
    expect(screen.getByText('Disney Plus')).toBeInTheDocument();
    expect(screen.queryByText('Netflix')).toBeNull();
  });

  it('puts the given action in the heading row, next to the title', () => {
    renderSummary(
      <EventWinnerSummary
        winners={[movie({})]}
        isFinished
        action={<a href="/r/soiree">Voir le récap</a>}
      />
    );
    const card = screen.getByRole('region', { name: 'Le film de la soirée' });
    expect(within(card).getByRole('link', { name: 'Voir le récap' })).toHaveAttribute(
      'href',
      '/r/soiree'
    );
  });

  it('lets the caller draw the rating area of the selected movie', async () => {
    renderSummary(
      <EventWinnerSummary
        winners={[movie({}), movie({ id: 'm2', title: 'Heat' })]}
        isFinished
        renderRating={(item) => <p>Notes de {item.title}</p>}
      />
    );
    expect(screen.getByText('Notes de Matrix')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Heat/ }));

    expect(screen.getByText('Notes de Heat')).toBeInTheDocument();
    expect(screen.queryByText('Notes de Matrix')).not.toBeInTheDocument();
  });

  function isoInDays(days: number): string {
    const day = new Date();
    day.setDate(day.getDate() + days);
    return [
      day.getFullYear(),
      String(day.getMonth() + 1).padStart(2, '0'),
      String(day.getDate()).padStart(2, '0'),
    ].join('-');
  }

  it('says tonight on the day of the night', () => {
    renderSummary(
      <EventWinnerSummary winners={[movie({})]} isFinished={false} date={isoInDays(0)} />
    );

    expect(screen.getByText('Ce soir, vous regardez')).toBeInTheDocument();
  });

  it('says tomorrow the day before the night', () => {
    renderSummary(
      <EventWinnerSummary winners={[movie({})]} isFinished={false} date={isoInDays(1)} />
    );

    expect(screen.getByText('Demain, vous regardez')).toBeInTheDocument();
  });

  it('names a later night by its date', () => {
    renderSummary(
      <EventWinnerSummary winners={[movie({})]} isFinished={false} date="2035-06-03" />
    );

    expect(screen.getByText('Le 3 juin 2035, vous regardez')).toBeInTheDocument();
  });

  it('offers several winners in draw order in a strip above the card and shows the first one', () => {
    renderSummary(
      <EventWinnerSummary
        winners={[movie({ id: 'm2', title: 'Alien' }), movie({ id: 'm1', title: 'Matrix' })]}
        isFinished={false}
      />
    );
    expect(screen.getByText('Ce soir, vous regardez')).toBeInTheDocument();
    const strip = screen.getByRole('list', { name: 'Films de la soirée' });
    const chips = within(strip).getAllByRole('button');
    expect(chips[0]).toHaveAccessibleName(/^Alien/);
    expect(chips[0]).toHaveTextContent('Gagnant 1');
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true');
    expect(chips[1]).toHaveAccessibleName(/^Matrix/);
    expect(chips[1]).toHaveTextContent('Gagnant 2');
    expect(chips[1]).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('heading', { level: 2, name: 'Alien' })).toBeInTheDocument();
  });

  it('marks the drawn movies I have not rated yet and the group score of the others', () => {
    const rated = { participantId: 'p1', value: 8, updatedAt: '2026-09-20T10:00:00Z' };
    renderSummary(
      <EventWinnerSummary
        winners={[movie({ id: 'm1', ratings: [rated] }), movie({ id: 'm2', title: 'Alien' })]}
        isFinished
        rating={ratingContext()}
      />
    );
    const chips = within(screen.getByRole('list', { name: 'Films de la soirée' })).getAllByRole(
      'button'
    );
    expect(chips[0]).toHaveTextContent('4,0/5');
    expect(chips[1]).toHaveTextContent('À noter');
  });

  it('says which drawn movies nobody has rated yet when I cannot rate', () => {
    renderSummary(
      <EventWinnerSummary
        winners={[movie({ id: 'm1' }), movie({ id: 'm2', title: 'Alien' })]}
        isFinished
        rating={ratingContext({ currentParticipantId: null })}
      />
    );
    const chips = within(screen.getByRole('list', { name: 'Films de la soirée' })).getAllByRole(
      'button'
    );
    expect(chips[1]).toHaveTextContent('Pas encore noté');
  });

  it('opens on the first drawn movie I have not rated yet', () => {
    const rated = { participantId: 'p1', value: 8, updatedAt: '2026-09-20T10:00:00Z' };
    renderSummary(
      <EventWinnerSummary
        winners={[movie({ id: 'm1', ratings: [rated] }), movie({ id: 'm2', title: 'Alien' })]}
        isFinished
        rating={ratingContext()}
      />
    );

    expect(screen.getByRole('button', { name: /^Alien/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Alien' })).toBeInTheDocument();
  });

  it('switches the card to another drawn movie from the strip, then rates it from the card', async () => {
    const user = userEvent.setup();
    const rated = { participantId: 'p1', value: 8, updatedAt: '2026-09-20T10:00:00Z' };
    renderSummary(
      <EventWinnerSummary
        winners={[
          movie({ id: 'm1', ratings: [rated] }),
          movie({ id: 'm2', title: 'Alien' }),
          movie({ id: 'm3', title: 'Heat' }),
        ]}
        isFinished
        rating={ratingContext()}
      />
    );

    await user.click(screen.getByRole('button', { name: /^Heat/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Heat' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Donner la première note' }));

    const dialog = await screen.findByRole('dialog', { name: 'Noter ce film' });
    expect(within(dialog).getByRole('heading', { name: 'Heat' })).toBeInTheDocument();
  });

  describe('a night of one', () => {
    const alone = { participants: [participants[0]!], currentParticipantId: 'p1' };

    it('asks to rate the movie, never for the first rating, and shows no group panel', () => {
      renderSummary(
        <EventWinnerSummary winners={[movie({})]} isFinished rating={ratingContext(alone)} />
      );

      expect(screen.getByRole('button', { name: 'Noter ce film' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Donner la première note' })).toBeNull();
      expect(screen.queryByRole('region', { name: 'Les notes de la soirée' })).toBeNull();
    });

    it('shows my own rating under the title and lets me change it from the card', async () => {
      const mine = { participantId: 'p1', value: 8, updatedAt: '2026-09-20T10:00:00Z' };
      renderSummary(
        <EventWinnerSummary
          winners={[movie({ ratings: [mine] })]}
          isFinished
          rating={ratingContext(alone)}
        />
      );

      expect(screen.getByText('Votre note')).toBeInTheDocument();
      expect(screen.getByText('4/5')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Les notes de la soirée' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Modifier ma note' }));
      expect(await screen.findByRole('dialog', { name: 'Noter ce film' })).toBeInTheDocument();
    });
  });

  it('keeps the colon of a French title attached to the word before it', () => {
    renderSummary(
      <EventWinnerSummary
        winners={[movie({ title: 'Captain America : First Avenger' })]}
        isFinished
      />
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'Captain America\u00a0: First Avenger' })
    ).toBeInTheDocument();
  });

  describe('ratings of a finished night', () => {
    it('invites the first rating and says nobody has rated yet', () => {
      renderSummary(
        <EventWinnerSummary winners={[movie({})]} isFinished rating={ratingContext()} />
      );

      expect(screen.getByRole('button', { name: 'Donner la première note' })).toBeInTheDocument();
      expect(screen.getByText('Personne n’a encore noté ce film.')).toBeInTheDocument();
    });

    it('invites me to rate once the others have', () => {
      const rated = movie({
        ratings: [{ participantId: 'p2', value: 9, updatedAt: '2026-09-20T10:00:00Z' }],
      });
      renderSummary(<EventWinnerSummary winners={[rated]} isFinished rating={ratingContext()} />);

      expect(screen.getByRole('button', { name: 'Noter ce film' })).toBeInTheDocument();
    });

    it('shows the group average, the scale, and offers to change my rating', () => {
      const rated = movie({
        ratings: [
          { participantId: 'p1', value: 7, updatedAt: '2026-09-20T10:00:00Z' },
          { participantId: 'p2', value: 9, updatedAt: '2026-09-20T10:00:00Z' },
        ],
      });
      renderSummary(<EventWinnerSummary winners={[rated]} isFinished rating={ratingContext()} />);

      expect(screen.getByText('Moyenne 4,0/5, 2 notes')).toBeInTheDocument();
      expect(
        screen.getByRole('img', {
          name: 'Échelle des notes de 0 à 5\u00a0: Vous 3,5/5, Bob 4,5/5. Moyenne 4,0/5.',
        })
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Modifier ma note' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Noter ce film' })).not.toBeInTheDocument();
    });

    it('lists the group with who has not rated yet', () => {
      const rated = movie({
        ratings: [{ participantId: 'p2', value: 9, updatedAt: '2026-09-20T10:00:00Z' }],
      });
      renderSummary(<EventWinnerSummary winners={[rated]} isFinished rating={ratingContext()} />);

      const items = within(
        screen.getByRole('region', { name: 'Les notes de la soirée' })
      ).getAllByRole('listitem');
      expect(items).toHaveLength(3);
      expect(within(items[0]!).getByText('Vous')).toBeInTheDocument();
      expect(within(items[0]!).getByText('Pas encore noté')).toBeInTheDocument();
      expect(within(items[1]!).getByText('Bob')).toBeInTheDocument();
      expect(within(items[1]!).getByText('4,5/5')).toBeInTheDocument();
      expect(within(items[2]!).getByText('Chloé')).toBeInTheDocument();
    });

    it('reads the ten scale', () => {
      const rated = movie({
        ratings: [{ participantId: 'p1', value: 7, updatedAt: '2026-09-20T10:00:00Z' }],
      });
      renderSummary(
        <EventWinnerSummary winners={[rated]} isFinished rating={ratingContext({ scale: 'ten' })} />
      );

      expect(screen.getByText('Moyenne 7,0/10, 1 note')).toBeInTheDocument();
    });

    it('lets a visitor read the ratings without rating', () => {
      const rated = movie({
        ratings: [{ participantId: 'p2', value: 9, updatedAt: '2026-09-20T10:00:00Z' }],
      });
      renderSummary(
        <EventWinnerSummary
          winners={[rated]}
          isFinished
          rating={ratingContext({ currentParticipantId: null })}
        />
      );

      expect(screen.queryByRole('button', { name: 'Noter ce film' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Modifier ma note' })).not.toBeInTheDocument();
      expect(screen.getByText('Moyenne 4,5/5, 1 note')).toBeInTheDocument();
    });

    it('lets a participant rate while the night is underway', () => {
      renderSummary(
        <EventWinnerSummary
          winners={[movie({})]}
          isFinished={false}
          ratingOpen
          rating={ratingContext()}
        />
      );

      expect(screen.getByRole('button', { name: 'Donner la première note' })).toBeInTheDocument();
    });

    it('invites someone signed out to sign in to rate that movie', () => {
      renderSummary(
        <EventWinnerSummary
          winners={[movie({ id: 'm-win' })]}
          isFinished
          rating={ratingContext({
            currentParticipantId: null,
            signInHref: (movieId) => `/login?returnTo=%2Fe%2Fsoiree%3Frate%3D${movieId}`,
          })}
        />
      );

      expect(screen.getByRole('link', { name: 'Se connecter pour noter' })).toHaveAttribute(
        'href',
        '/login?returnTo=%2Fe%2Fsoiree%3Frate%3Dm-win'
      );
      expect(screen.queryByRole('button', { name: 'Noter ce film' })).not.toBeInTheDocument();
    });

    it('puts hosting their own night first for someone who was not there, signing in to rate after it', () => {
      renderSummary(
        <EventWinnerSummary
          winners={[movie({ id: 'm-win' })]}
          isFinished
          rating={ratingContext({
            currentParticipantId: null,
            signInHref: (movieId) => `/login?returnTo=%2Fe%2Fsoiree%3Frate%3D${movieId}`,
            hostYourOwnHref: '/register?returnTo=%2Fnew',
          })}
        />
      );

      const links = screen.getAllByRole('link').map((link) => link.textContent);
      expect(links.slice(0, 2)).toEqual(['Organisez la vôtre', 'Se connecter pour noter']);
      expect(screen.getByRole('link', { name: 'Organisez la vôtre' })).toHaveAttribute(
        'href',
        '/register?returnTo=%2Fnew'
      );
    });

    it('moves on to the next drawn movie not rated yet, recalling the one just saved', async () => {
      renderSummary(
        <EventWinnerSummary
          winners={[movie({ id: 'm1', title: 'Matrix' }), movie({ id: 'm2', title: 'Alien' })]}
          isFinished
          rating={ratingContext()}
        />
      );

      await userEvent.click(screen.getByRole('button', { name: 'Donner la première note' }));
      const first = screen.getByRole('dialog', { name: 'Noter ce film' });
      expect(within(first).getByRole('heading', { name: 'Matrix' })).toBeInTheDocument();
      expect(within(first).getByText('Film 1 sur 2')).toBeInTheDocument();
      await userEvent.click(within(first).getByRole('button', { name: 'Passer ce film' }));

      const second = screen.getByRole('dialog', { name: 'Noter ce film' });
      expect(within(second).getByRole('heading', { name: 'Alien' })).toBeInTheDocument();
      expect(within(second).getByText('Film 2 sur 2')).toBeInTheDocument();
    });

    it('closes on the ratings once every drawn movie carries my rating', async () => {
      const context = ratingContext();
      const rated = { participantId: 'p1', value: 6, updatedAt: '2026-09-20T10:00:00Z' };
      renderSummary(
        <EventWinnerSummary
          winners={[
            movie({ id: 'm1', title: 'Matrix' }),
            movie({ id: 'm2', title: 'Alien', ratings: [rated] }),
          ]}
          isFinished
          rating={context}
        />
      );

      await userEvent.click(screen.getByRole('button', { name: 'Donner la première note' }));
      const dialog = screen.getByRole('dialog', { name: 'Noter ce film' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Noter 4 étoiles' }));
      expect(context.onSave).toHaveBeenCalledWith('m1', 8);

      await userEvent.click(await within(dialog).findByRole('button', { name: 'Voir les notes' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('shows nothing about ratings before the night is over', () => {
      const rated = movie({
        ratings: [{ participantId: 'p2', value: 9, updatedAt: '2026-09-20T10:00:00Z' }],
      });
      renderSummary(
        <EventWinnerSummary winners={[rated]} isFinished={false} rating={ratingContext()} />
      );

      expect(screen.queryByRole('button', { name: 'Noter ce film' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Voir les notes/ })).not.toBeInTheDocument();
    });

    it('saves the picked stars for that movie as soon as they are picked', async () => {
      const context = ratingContext();
      renderSummary(
        <EventWinnerSummary winners={[movie({ id: 'm-win' })]} isFinished rating={context} />
      );

      await userEvent.click(screen.getByRole('button', { name: 'Donner la première note' }));
      const dialog = screen.getByRole('dialog', { name: 'Noter ce film' });
      await userEvent.click(within(dialog).getByRole('button', { name: 'Noter 4 étoiles' }));

      expect(context.onSave).toHaveBeenCalledWith('m-win', 8);
      expect(await within(dialog).findByRole('status')).toHaveTextContent('Enregistré');
    });

    it('keeps a failure from an earlier attempt out of a freshly opened dialog', async () => {
      const context = ratingContext({
        error: 'Votre note n’a pas été enregistrée. Réessayez.',
        onSave: vi.fn().mockResolvedValue(false),
      });
      renderSummary(<EventWinnerSummary winners={[movie({})]} isFinished rating={context} />);

      await userEvent.click(screen.getByRole('button', { name: 'Donner la première note' }));
      const dialog = screen.getByRole('dialog', { name: 'Noter ce film' });
      expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Noter 4 étoiles' }));
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Réessayez');
    });

    it('opens the rating dialog of the movie named by the reminder link on arrival, once', () => {
      const onAutoOpen = vi.fn();
      renderSummary(
        <EventWinnerSummary
          winners={[movie({ id: 'm1', title: 'Matrix' }), movie({ id: 'm2', title: 'Alien' })]}
          isFinished
          rating={ratingContext({ autoOpenMovieId: 'm2', onAutoOpen })}
        />
      );

      const dialog = screen.getByRole('dialog', { name: 'Noter ce film' });
      expect(within(dialog).getByRole('heading', { name: 'Alien' })).toBeInTheDocument();
      expect(onAutoOpen).toHaveBeenCalledOnce();
    });

    it('opens nothing on arrival when the link names no movie', () => {
      renderSummary(
        <EventWinnerSummary
          winners={[movie({})]}
          isFinished
          rating={ratingContext({ autoOpenMovieId: null, onAutoOpen: vi.fn() })}
        />
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
