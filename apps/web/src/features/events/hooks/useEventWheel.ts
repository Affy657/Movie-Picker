import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteEventWheel,
  deleteEventWinner,
  postEventWheel,
  postEventWinner,
} from '@/features/events/api/eventsApi';
import { API_ERROR_REASONS, ApiError, getErrorMessage } from '@/shared/api/apiError';
import type { EventData } from '@/features/events/types';
import type { MovieData } from '@/shared/types/movie';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useAnalytics } from '@/shared/hooks/useAnalytics';
import {
  remainingWheelRevealDelayMs,
  WHEEL_REPLAY_MIN_SPIN_MS,
  WHEEL_SPIN_DURATION_MS,
} from '@/shared/utils/wheelSpin';
import { wheelSliceWeights } from '@/features/events/lib/wheelSliceWeights';
import { wheelSound } from '@/features/events/lib/wheelSound';
import { isWheelLocked, isNightHost } from '@/features/events/lib/nightRules';
import { useWheelSelection } from '@/features/events/hooks/useWheelSelection';
import { useWinnerAnnouncement } from '@/features/events/hooks/useWinnerAnnouncement';

export type EventPrimaryAction = 'add' | 'spin' | null;

export type EventWheelState = {
  isHost: boolean;
  winnerIds: string[];
  spinWinner: MovieData | null;
  spinPool: MovieData[];
  spinWeights: number[];
  winnerIndex: number;
  wheelKey: number;
  spinDurationMs: number;
  loading: boolean;
  error: string | null;
  isModalOpen: boolean;
  canSpin: boolean;

  spinDisabled: boolean;
  spinDisabledHint: string | null;
  remainingDraws: number;
  winnerCount: number;
  primaryAction: EventPrimaryAction;
  showRemoveWinner: boolean;
  showReset: boolean;
  noMovie: boolean;
  canRelaunchFromModal: boolean;
  wheelLocked: boolean;
  launch: () => void;
  reset: () => void;
  dismissModal: () => void;
  revealWinner: () => void;

  manualReveal: boolean;
  spunHere: boolean;
  manualMode: boolean;
  removalMode: boolean;
  drawableMovies: MovieData[];
  enterManualMode: () => void;
  cancelManualMode: () => void;
  pickWinnerManually: (movie: MovieData) => void;
  enterRemovalMode: () => void;
  cancelRemovalMode: () => void;
  removeWinner: (movie: MovieData) => void;
};

type UseEventWheelOptions = {
  slug: string;
  event: EventData | undefined;
  movies: MovieData[];
  onWheelDone: () => void;
};

type SpinKind = 'draw' | 'replay' | 'manual';

type WheelSpin = {
  open: boolean;
  key: number;
  kind: SpinKind;
  pool: MovieData[];
  winner: MovieData | null;
  winnerIndex: number;
  durationMs: number;
};

const NO_SPIN: WheelSpin = {
  open: false,
  key: 0,
  kind: 'draw',
  pool: [],
  winner: null,
  winnerIndex: -1,
  durationMs: WHEEL_SPIN_DURATION_MS,
};

function openSpin(
  previous: WheelSpin,
  next: Pick<WheelSpin, 'kind' | 'pool' | 'winner' | 'winnerIndex' | 'durationMs'>
): WheelSpin {
  return { ...next, open: true, key: previous.key + 1 };
}

function withoutWinner(spin: WheelSpin): WheelSpin {
  return spin.winner === null ? spin : { ...spin, winner: null };
}

function lastPick(event: EventData | undefined) {
  return event?.winners?.at(-1) ?? null;
}

type SpinAvailability = {
  moviesCount: number;
  noEligibleMovie: boolean;
  remainingDraws: number;
  winnerCount: number;
  drawableCount: number;
};

function spinDisabledHintOf(s: SpinAvailability, t: Translate): string | null {
  if (s.moviesCount === 0) return t('events.wheel.emptyPlaceholder');
  if (s.noEligibleMovie) return t('events.wheel.allExcludedHint');
  if (s.remainingDraws === 0)
    return pluralizeCount(
      s.winnerCount,
      'events.wheel.allDrawnHintOne',
      'events.wheel.allDrawnHintMany',
      t
    );
  if (s.drawableCount === 0) return t('events.wheel.nothingLeftToDrawHint');
  return null;
}

function listedMovieOrWinner(winner: MovieData, listed: readonly MovieData[]): MovieData {
  return listed.find((m) => m.id === winner.id) ?? winner;
}

function isConcurrentUpdate(error: unknown): boolean {
  return ApiError.is(error) && error.reason === API_ERROR_REASONS.concurrentUpdate;
}

async function drawRetryingAConcurrentWrite(
  slug: string,
  seenWinners: number
): ReturnType<typeof postEventWheel> {
  try {
    return await postEventWheel(slug, seenWinners);
  } catch (error) {
    if (!isConcurrentUpdate(error)) throw error;
    return postEventWheel(slug, seenWinners);
  }
}

type DrawSeenElsewhere = { pool: MovieData[]; winnerIndex: number; winner: MovieData };

function drawSeenElsewhere(
  pickedId: string,
  movies: readonly MovieData[],
  winnerIds: readonly string[]
): DrawSeenElsewhere | null {
  const pool = movies.filter(
    (m) => !m.excludedFromWheel && (m.id === pickedId || !winnerIds.includes(m.id))
  );
  const winnerIndex = pool.findIndex((m) => m.id === pickedId);
  const winner = pool[winnerIndex];
  return winner ? { pool, winnerIndex, winner } : null;
}

function primaryActionOf(input: {
  canSpin: boolean;
  noMovie: boolean;
  guestCanAdd: boolean;
}): EventPrimaryAction {
  if (input.canSpin) return input.noMovie ? 'add' : 'spin';
  return input.guestCanAdd ? 'add' : null;
}

export function useEventWheel({
  slug,
  event,
  movies,
  onWheelDone,
}: UseEventWheelOptions): EventWheelState {
  const { t } = useTranslation();
  const { track } = useAnalytics();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [spin, setSpin] = useState<WheelSpin>(NO_SPIN);
  const isModalOpen = spin.open;
  const spinWinner = spin.winner;
  const replaying = spin.kind === 'replay';
  const manualReveal = spin.kind === 'manual';
  const last = lastPick(event);
  const [pendingRevealId, setPendingRevealId] = useState<string | null>(() =>
    last && remainingWheelRevealDelayMs(last.pickMethod, last.pickedAt) > 0 ? last.movieId : null
  );
  const [settledPickId, setSettledPickId] = useState<string | null>(last?.movieId ?? null);
  const spinWinnerId = spinWinner?.id ?? null;
  const wheelMode = event?.config?.wheelMode ?? 'strictRandom';
  const spinWeights = useMemo(
    () => wheelSliceWeights(spin.pool, wheelMode),
    [spin.pool, wheelMode]
  );
  const [locallyDrawnIds, setLocallyDrawnIds] = useState<string[]>([]);
  const selection = useWheelSelection();
  const { manualMode, removalMode, selecting, endSelection, cancelRemovalMode } = selection;
  const { announceWinner, announceAfterSpin } = useWinnerAnnouncement(slug);

  const isHost = isNightHost(event);
  const safeMovies = useMemo(() => movies ?? [], [movies]);
  const moviesCount = safeMovies.length;
  const eligibleMovies = useMemo(
    () => safeMovies.filter((m) => !m.excludedFromWheel),
    [safeMovies]
  );
  const noEligibleMovie = moviesCount > 0 && eligibleMovies.length === 0;

  const allWinnerIds = useMemo(
    () => (event?.winners ?? []).map((w) => w.movieId),
    [event?.winners]
  );
  const unsettledPickId = last?.movieId === settledPickId ? undefined : last?.movieId;
  const winnerIds = useMemo(
    () => allWinnerIds.filter((id) => id !== pendingRevealId && id !== unsettledPickId),
    [allWinnerIds, pendingRevealId, unsettledPickId]
  );
  useEffect(() => {
    setLocallyDrawnIds((ids) =>
      ids.some((id) => allWinnerIds.includes(id))
        ? ids.filter((id) => !allWinnerIds.includes(id))
        : ids
    );
  }, [allWinnerIds]);

  const drawnIds = useMemo(() => {
    const merged = [...allWinnerIds];
    for (const id of locallyDrawnIds) {
      if (!merged.includes(id)) merged.push(id);
    }
    return merged;
  }, [allWinnerIds, locallyDrawnIds]);
  const drawableMovies = useMemo(
    () => eligibleMovies.filter((m) => !drawnIds.includes(m.id)),
    [eligibleMovies, drawnIds]
  );

  const winnerCount = event?.config?.winnerCount ?? 1;
  const remainingDraws = Math.max(0, winnerCount - drawnIds.length);

  const lastPickedAt = last?.pickedAt;
  const lastPickMethod = last?.pickMethod;
  const lastMovieId = last?.movieId;
  const revealedHereIdRef = useRef<string | null>(null);
  const launchInFlightRef = useRef(false);
  const replaySourceRef = useRef({ movies: safeMovies, winnerIds: allWinnerIds });

  useEffect(() => {
    replaySourceRef.current = { movies: safeMovies, winnerIds: allWinnerIds };
  }, [safeMovies, allWinnerIds]);

  useEffect(() => {
    if (lastPickedAt) setError(null);
  }, [lastMovieId, lastPickedAt]);

  useEffect(() => {
    if (isModalOpen) return undefined;
    setSettledPickId(lastMovieId ?? null);
    const delay =
      lastMovieId === revealedHereIdRef.current
        ? 0
        : remainingWheelRevealDelayMs(lastPickMethod, lastPickedAt);
    if (delay <= 0) {
      setPendingRevealId(null);
      setSpin(withoutWinner);
      return undefined;
    }
    setPendingRevealId(lastMovieId ?? null);
    setSpin(withoutWinner);
    const source = replaySourceRef.current;
    const replay =
      lastMovieId && !launchInFlightRef.current
        ? drawSeenElsewhere(lastMovieId, source.movies, source.winnerIds)
        : null;
    if (replay) {
      setSpin((previous) =>
        openSpin(previous, {
          kind: 'replay',
          pool: replay.pool,
          winner: replay.winner,
          winnerIndex: replay.winnerIndex,
          durationMs: Math.max(delay, WHEEL_REPLAY_MIN_SPIN_MS),
        })
      );
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setPendingRevealId(null);
      setSpin(withoutWinner);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [lastMovieId, lastPickMethod, lastPickedAt, isModalOpen]);

  const launch = useCallback(() => {
    if (launchInFlightRef.current) return;
    launchInFlightRef.current = true;
    wheelSound.unlock();
    setError(null);
    setLoading(true);
    drawRetryingAConcurrentWrite(slug, drawnIds.length)
      .then((res) => {
        const drawn = listedMovieOrWinner(res.winner, safeMovies);
        const drawnNow = drawableMovies.some((m) => m.id === drawn.id);
        const pool = drawnNow ? drawableMovies : [drawn];
        setLocallyDrawnIds((ids) => (ids.includes(drawn.id) ? ids : [...ids, drawn.id]));
        setPendingRevealId(drawn.id);
        setSpin((previous) =>
          openSpin(previous, {
            kind: 'draw',
            pool,
            winner: drawn,
            winnerIndex: pool.findIndex((m) => m.id === drawn.id),
            durationMs: WHEEL_SPIN_DURATION_MS,
          })
        );
        announceAfterSpin();
        track('movie_picked', { method: 'wheel' });
      })
      .catch((err) => setError(getErrorMessage(err, t('events.wheel.launchError'))))
      .finally(() => {
        launchInFlightRef.current = false;
        setLoading(false);
      });
  }, [slug, drawnIds.length, safeMovies, drawableMovies, announceAfterSpin, track, t]);

  const pickWinnerManually = useCallback(
    (movie: MovieData) => {
      setError(null);
      setLoading(true);
      postEventWinner(slug, movie.id)
        .then((res) => {
          const picked = listedMovieOrWinner(res.winner, [movie]);
          setPendingRevealId(null);
          setLocallyDrawnIds((ids) => (ids.includes(picked.id) ? ids : [...ids, picked.id]));
          setSpin((previous) =>
            openSpin(previous, {
              kind: 'manual',
              pool: [picked],
              winner: picked,
              winnerIndex: 0,
              durationMs: previous.durationMs,
            })
          );
          endSelection();
          track('movie_picked', { method: 'manual' });
        })
        .catch((err) => setError(getErrorMessage(err, t('events.wheel.manualPickError'))))
        .finally(() => setLoading(false));
    },
    [slug, endSelection, track, t]
  );

  const forgetDraws = useCallback(() => {
    setPendingRevealId(null);
    setSpin(withoutWinner);
    setLocallyDrawnIds([]);
    cancelRemovalMode();
  }, [cancelRemovalMode]);

  const removeWinner = useCallback(
    (movie: MovieData) => {
      setError(null);
      setLoading(true);
      deleteEventWinner(slug, movie.id)
        .then(() => {
          forgetDraws();
          onWheelDone();
        })
        .catch((err) => setError(getErrorMessage(err, t('events.wheel.removeWinnerError'))))
        .finally(() => setLoading(false));
    },
    [slug, forgetDraws, onWheelDone, t]
  );

  const reset = useCallback(() => {
    setError(null);
    setLoading(true);
    deleteEventWheel(slug)
      .then(() => {
        forgetDraws();
        onWheelDone();
      })
      .catch((err) => setError(getErrorMessage(err, t('events.wheel.resetError'))))
      .finally(() => setLoading(false));
  }, [slug, forgetDraws, onWheelDone, t]);

  const revealWinner = useCallback(() => {
    revealedHereIdRef.current = spinWinnerId;
    setPendingRevealId(null);
    if (!replaying) announceWinner();
  }, [announceWinner, spinWinnerId, replaying]);

  const dismissModal = useCallback(() => {
    revealedHereIdRef.current = spinWinnerId;
    setSpin((previous) => ({ ...previous, open: false }));
    setPendingRevealId(null);
    if (!replaying) announceWinner();
    onWheelDone();
  }, [onWheelDone, announceWinner, spinWinnerId, replaying]);

  const isOpenForActions = isHost && !!event && !event.isFinished;
  const hasWinner = allWinnerIds.length > 0;
  const canSpin = isOpenForActions && !selecting;

  const spinDisabledHint = spinDisabledHintOf(
    {
      moviesCount,
      noEligibleMovie,
      remainingDraws,
      winnerCount,
      drawableCount: drawableMovies.length,
    },
    t
  );
  const spinDisabled = spinDisabledHint !== null;
  const primaryAction = primaryActionOf({
    canSpin,
    noMovie: moviesCount === 0,
    guestCanAdd: !isHost && !!event && !event.isFinished && !hasWinner && !selecting,
  });

  return {
    isHost,
    winnerIds,
    spinWinner,
    spinPool: spin.pool,
    spinWeights,
    winnerIndex: spin.winnerIndex,
    wheelKey: spin.key,
    spinDurationMs: spin.durationMs,
    loading,
    error,
    isModalOpen,
    canSpin,
    spinDisabled,
    spinDisabledHint,
    remainingDraws,
    winnerCount,
    primaryAction,
    showRemoveWinner: isOpenForActions && hasWinner && !selecting,
    showReset: isOpenForActions && hasWinner && !selecting,
    noMovie: moviesCount === 0,
    canRelaunchFromModal:
      isOpenForActions &&
      !manualReveal &&
      !replaying &&
      remainingDraws > 0 &&
      drawableMovies.length > 0,
    wheelLocked: isWheelLocked(allWinnerIds, locallyDrawnIds),
    launch,
    reset,
    dismissModal,
    revealWinner,

    manualReveal,
    spunHere: spin.kind === 'draw',
    manualMode,
    removalMode,
    drawableMovies,
    enterManualMode: selection.enterManualMode,
    cancelManualMode: selection.cancelManualMode,
    pickWinnerManually,
    enterRemovalMode: selection.enterRemovalMode,
    cancelRemovalMode,
    removeWinner,
  };
}
