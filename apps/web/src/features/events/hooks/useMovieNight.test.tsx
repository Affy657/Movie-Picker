import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { LocaleProvider } from '@/shared/i18n';
import type { EventData } from '@/shared/types/event';
import type { MovieData } from '@/shared/types/movie';
import { useMovieNight } from '@/features/events/hooks/useMovieNight';
import { useEventDetailPage } from '@/features/events/hooks/useEventDetailPage';
import { useEventMovieVoting } from '@/features/events/pages/event-detail/useEventMovieVoting';
import type { OfflineVoteOutcome } from '@/features/events/offline/useOfflineVoteReplay';
import {
  addMovieToEvent,
  markMovieAsSeen,
  removeMovieFromEvent,
  setMovieWheelExclusion,
  unmarkMovieAsSeen,
} from '@/features/events/api/eventMoviesApi';

vi.mock('@/features/events/hooks/useEventDetailPage', () => ({ useEventDetailPage: vi.fn() }));
vi.mock('@/features/events/pages/event-detail/useEventMovieVoting', () => ({
  useEventMovieVoting: vi.fn(),
}));
vi.mock('@/features/events/api/eventMoviesApi', () => ({
  addMovieToEvent: vi.fn(),
  markMovieAsSeen: vi.fn(),
  unmarkMovieAsSeen: vi.fn(),
  removeMovieFromEvent: vi.fn(),
  setMovieWheelExclusion: vi.fn(),
}));

const film: MovieData = {
  id: 'm1',
  eventId: 'e1',
  participantId: 'p1',
  tmdbId: 14306,
  title: 'Marley & moi',
  year: '2008',
  posterPath: null,
  proposerPseudo: 'Alice',
  score: 0,
  up: 0,
  down: 0,
  seenByPseudos: [],
};

const handleVote = vi.fn();
const refreshAll = vi.fn();
const setActionError = vi.fn();
const dismissOfflineVoteOutcome = vi.fn();

function page(
  overrides: {
    event?: Partial<EventData>;
    movies?: MovieData[];
    mine?: boolean;
    offlineVoteOutcome?: OfflineVoteOutcome;
  } = {}
) {
  vi.mocked(useEventDetailPage).mockReturnValue({
    event: { id: 'e1', title: 'Ciné-club', slug: 'Ab3x', isHost: false, ...overrides.event },
    movies: overrides.movies ?? [film],
    participant: overrides.mine === false ? null : { participantId: 'p1', pseudo: 'Alice' },
    refreshAll,
    setActionError,
    actionError: null,
    eventQuery: { isSuccess: true },
    moviesQuery: { isSuccess: true },
    offlineVoteOutcome: overrides.offlineVoteOutcome ?? null,
    dismissOfflineVoteOutcome,
  } as unknown as ReturnType<typeof useEventDetailPage>);
}

function wrapper({ children }: { children: ReactNode }) {
  return <LocaleProvider>{children}</LocaleProvider>;
}

const dune = {
  tmdbId: 438631,
  mediaType: 'movie' as const,
  title: 'Dune',
  year: '2021',
  posterPath: '/dune.jpg',
  genreIds: [878],
};

function renderNight(target: { tmdbId: number; title?: typeof dune } = { tmdbId: 14306 }) {
  return renderHook(() => useMovieNight({ slug: 'Ab3x', mediaType: 'movie', ...target }), {
    wrapper,
  });
}

describe('useMovieNight', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useEventMovieVoting).mockReturnValue({
      handleVote,
    } as unknown as ReturnType<typeof useEventMovieVoting>);
  });

  it('finds the film in the night and lets its proposer act on it', () => {
    page();
    const { result } = renderNight();

    expect(result.current.movie?.id).toBe('m1');
    expect(result.current.canAct).toBe(true);
    expect(result.current.canRemove).toBe(true);
    expect(result.current.canToggleWheel).toBe(false);
    expect(result.current.loaded).toBe(true);
  });

  it('gives the host the draw toggle and locks removal once a winner is drawn', () => {
    page({
      event: { isHost: true, winners: [{ movieId: 'm9' }] } as Partial<EventData>,
      mine: true,
    });
    const { result } = renderNight();

    expect(result.current.canToggleWheel).toBe(true);
    expect(result.current.canRemove).toBe(false);
  });

  it('ignores a film of another kind with the same id', () => {
    page({ movies: [{ ...film, mediaType: 'tv' }] });
    const { result } = renderNight();

    expect(result.current.movie).toBeNull();
    expect(result.current.canRemove).toBe(false);
  });

  it('votes through the night voting', () => {
    page();
    const { result } = renderNight();

    act(() => result.current.vote(1));

    expect(handleVote).toHaveBeenCalledWith('m1', 1);
  });

  it('passes on what became of the votes cast offline, and lets the bar dismiss it', () => {
    const outcome = { saved: 0, refused: 1, reason: 'Soirée terminée.' };
    page({ offlineVoteOutcome: outcome });
    const { result } = renderNight();

    expect(result.current.offlineVoteOutcome).toEqual(outcome);
    act(() => result.current.dismissOfflineVoteOutcome());
    expect(dismissOfflineVoteOutcome).toHaveBeenCalled();
  });

  it('passes on a vote refused because every vote is used, with the night limit', () => {
    const dismissVoteLimit = vi.fn();
    vi.mocked(useEventMovieVoting).mockReturnValue({
      handleVote,
      voteLimitReached: true,
      dismissVoteLimit,
    } as unknown as ReturnType<typeof useEventMovieVoting>);
    page({ event: { config: { maxVotesPerParticipant: 3 } } as Partial<EventData> });
    const { result } = renderNight();

    expect(result.current.voteLimitReached).toBe(true);
    expect(result.current.maxVotes).toBe(3);
    act(() => result.current.dismissVoteLimit());
    expect(dismissVoteLimit).toHaveBeenCalled();
  });

  it('marks and unmarks the film as seen', async () => {
    page();
    const { result, rerender } = renderNight();

    await act(() => result.current.toggleSeen());
    expect(markMovieAsSeen).toHaveBeenCalledWith('Ab3x', 'm1', 'p1');
    expect(refreshAll).toHaveBeenCalled();

    page({ movies: [{ ...film, seenByPseudos: ['Alice'] }] });
    rerender();
    await act(() => result.current.toggleSeen());
    expect(unmarkMovieAsSeen).toHaveBeenCalledWith('Ab3x', 'm1', 'p1');
  });

  it('reports a seen mark that failed', async () => {
    page();
    vi.mocked(markMovieAsSeen).mockRejectedValueOnce(new Error('down'));
    const { result } = renderNight();

    await act(() => result.current.toggleSeen());

    expect(setActionError).toHaveBeenLastCalledWith('down');
  });

  it('excludes the film from the draw when the host toggles it', async () => {
    page({ event: { isHost: true } });
    const { result } = renderNight();

    await act(() => result.current.toggleWheel());

    expect(setMovieWheelExclusion).toHaveBeenCalledWith('Ab3x', 'm1', true);
  });

  it('reports a draw toggle that failed', async () => {
    page({ event: { isHost: true }, movies: [{ ...film, excludedFromWheel: true }] });
    vi.mocked(setMovieWheelExclusion).mockRejectedValueOnce(new Error('nope'));
    const { result } = renderNight();

    await act(() => result.current.toggleWheel());

    expect(setMovieWheelExclusion).toHaveBeenCalledWith('Ab3x', 'm1', false);
    expect(setActionError).toHaveBeenLastCalledWith('nope');
  });

  it('removes the film and says whether it worked', async () => {
    page();
    const { result } = renderNight();

    let removed = false;
    await act(async () => {
      removed = await result.current.remove();
    });
    expect(removeMovieFromEvent).toHaveBeenCalledWith('Ab3x', 'm1', 'p1');
    expect(removed).toBe(true);

    vi.mocked(removeMovieFromEvent).mockRejectedValueOnce(new Error('locked'));
    await act(async () => {
      removed = await result.current.remove();
    });
    expect(removed).toBe(false);
    expect(setActionError).toHaveBeenLastCalledWith('locked');
  });

  it('does nothing for a visitor who is not part of the night', async () => {
    page({ mine: false });
    const { result } = renderNight();

    await act(() => result.current.toggleSeen());
    let removed = true;
    await act(async () => {
      removed = await result.current.remove();
    });

    expect(result.current.canAct).toBe(false);
    expect(markMovieAsSeen).not.toHaveBeenCalled();
    expect(removed).toBe(false);
  });

  it('proposes the film of the page to the night it is not in yet', async () => {
    page();
    vi.mocked(addMovieToEvent).mockResolvedValue(film);
    const { result } = renderNight({ tmdbId: dune.tmdbId, title: dune });
    expect(result.current.movie).toBeNull();
    expect(result.current.canPropose).toBe(true);

    await act(() => result.current.propose());

    expect(addMovieToEvent).toHaveBeenCalledWith(
      'Ab3x',
      expect.objectContaining({ tmdbId: 438631, title: 'Dune', participantId: 'p1' })
    );
    expect(refreshAll).toHaveBeenCalled();
  });

  it('reports a proposal the night refused', async () => {
    page();
    vi.mocked(addMovieToEvent).mockRejectedValueOnce(new Error('Limite atteinte'));
    const { result } = renderNight({ tmdbId: dune.tmdbId, title: dune });

    await act(() => result.current.propose());

    expect(setActionError).toHaveBeenLastCalledWith('Limite atteinte');
  });

  it('offers no proposal to a visitor, in a finished night, or for a film already in', () => {
    page({ mine: false });
    expect(renderNight({ tmdbId: dune.tmdbId, title: dune }).result.current.canPropose).toBe(false);

    page({ event: { isFinished: true } });
    expect(renderNight({ tmdbId: dune.tmdbId, title: dune }).result.current.canPropose).toBe(false);

    page();
    expect(
      renderNight({ tmdbId: 14306, title: { ...dune, tmdbId: 14306 } }).result.current.canPropose
    ).toBe(false);
  });
});
