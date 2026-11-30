import { useCallback, useEffect, useMemo, useState } from 'react';
import { onlineManager, useQueryClient } from '@tanstack/react-query';
import {
  getStoredParticipant,
  removeStoredParticipant,
  setStoredParticipant,
} from '@/shared/utils/eventIdentityStorage';
import type { EventData } from '@/shared/types/event';
import { invalidateMyNights } from '@/shared/api/invalidateMyNights';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useEvent } from '@/features/events/hooks/useEvent';
import { useMovies } from '@/features/events/hooks/useMovies';
import { invalidateWatched } from '@/features/movies/hooks/invalidateWatched';
import { withNightRules } from '@/features/movies/utils/contentWarnings';
import { imposedThemeOf, withImposedTheme } from '@/features/events/lib/imposedTheme';
import { useEventLive } from '@/features/events/hooks/useEventLive';
import { useEventLiveStream } from '@/features/events/hooks/useEventLiveStream';
import {
  forgetLastEventSnapshot,
  readLastEventSnapshot,
  saveLastEventSnapshot,
} from '@/shared/utils/offlineEventStorage';
import { ApiError } from '@/shared/api/apiError';
import { applyQueuedVotes, useQueuedVotes } from '@/features/events/offline/queuedVotes';
import { useSendingVotes } from '@/features/events/offline/sendingVotes';
import { useOfflineVoteReplay } from '@/features/events/offline/useOfflineVoteReplay';

const MOVIE_NIGHTS_KEY = [...queryKeys.movies.all, 'nights'] as const;

function isParticipantGone(participantId: string, event: EventData | null, slug: string): boolean {
  if (event?.slug !== slug || !event.participants) return false;
  return !event.participants.some((p) => p.id === participantId);
}

export function useEventDetailPage(
  slug: string | undefined,
  initialActionError: string | null = null
) {
  const queryClient = useQueryClient();

  const [unreachableSlug, setUnreachableSlug] = useState<string | null>(null);
  const offlineCopy = useMemo(
    () =>
      slug && (unreachableSlug === slug || !onlineManager.isOnline())
        ? readLastEventSnapshot(slug)
        : null,
    [slug, unreachableSlug]
  );
  const [liveConnected, setLiveConnected] = useState(false);
  const eventQuery = useEvent(slug, { live: !liveConnected, offlineCopy });
  const event = eventQuery.data ?? null;
  const eventUnreachable =
    eventQuery.data === undefined && ApiError.is(eventQuery.error) && eventQuery.error.code === 0;
  useEffect(() => {
    if (slug && eventUnreachable) setUnreachableSlug(slug);
  }, [slug, eventUnreachable]);
  const showingOfflineCopy =
    offlineCopy !== null &&
    eventQuery.data !== undefined &&
    eventQuery.dataUpdatedAt === offlineCopy.savedAt;

  const moviesQueryEnabled = !!slug;
  const { moviesRefetchInterval } = useEventLive(event ?? undefined, { moviesQueryEnabled });

  const [participant, setParticipant] = useState<{ participantId: string; pseudo: string } | null>(
    () => (slug ? getStoredParticipant(slug) : null)
  );

  const moviesQuery = useMovies(slug, {
    enabled: moviesQueryEnabled,
    refetchInterval: liveConnected ? false : moviesRefetchInterval,
    participantId: participant?.participantId ?? null,
    offlineCopy,
  });
  const queuedVotes = useQueuedVotes(slug);
  const sendingVotes = useSendingVotes(slug);
  const serverMovies = moviesQuery.data;
  const participantId = participant?.participantId ?? null;
  const hideAdultTitles = event?.config?.hideAdultTitles;
  const imposedTheme = imposedThemeOf(event?.config);
  const movies = useMemo(
    () =>
      withImposedTheme(
        withNightRules(
          applyQueuedVotes(serverMovies ?? [], [...queuedVotes, ...sendingVotes], participantId),
          { hideAdultTitles }
        ),
        imposedTheme
      ),
    [serverMovies, queuedVotes, sendingVotes, participantId, hideAdultTitles, imposedTheme]
  );

  const refreshLive = useCallback(() => {
    if (!slug) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.event.detail(slug) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.movies.list(slug) });
  }, [slug, queryClient]);
  const live = useEventLiveStream({
    slug,
    enabled: !!event && !event.isFinished,
    participantId,
    onChanged: refreshLive,
  });
  useEffect(() => {
    setLiveConnected(live.connected);
  }, [live.connected]);

  const copySavedAt = offlineCopy?.savedAt;
  const freshEvent =
    eventQuery.isFetchedAfterMount && eventQuery.dataUpdatedAt !== copySavedAt
      ? eventQuery.data
      : undefined;
  const freshMovies =
    moviesQuery.isFetchedAfterMount && moviesQuery.dataUpdatedAt !== copySavedAt
      ? moviesQuery.data
      : undefined;
  useEffect(() => {
    if (!slug || !freshEvent || !freshMovies || freshEvent.slug !== slug) return;
    saveLastEventSnapshot({ slug, savedAt: Date.now(), event: freshEvent, movies: freshMovies });
  }, [slug, freshEvent, freshMovies]);

  const eventGone = ApiError.is(eventQuery.error) && eventQuery.error.code === 404;
  useEffect(() => {
    if (slug && eventGone) forgetLastEventSnapshot(slug);
  }, [slug, eventGone]);
  const [actionError, setActionError] = useState<string | null>(initialActionError);

  useEffect(() => {
    if (!slug) {
      setParticipant(null);
      return;
    }
    const stored = getStoredParticipant(slug);
    if (stored && !isParticipantGone(stored.participantId, event, slug)) {
      setParticipant(stored);
      return;
    }
    if (stored) removeStoredParticipant(slug);
    if (event?.slug !== slug) {
      setParticipant(null);
      return;
    }
    const mine = event.myParticipant;
    if (mine?.id && mine.pseudo) {
      const p = { participantId: mine.id, pseudo: mine.pseudo };
      setStoredParticipant(slug, p.participantId, p.pseudo);
      setParticipant(p);
      return;
    }
    setParticipant(null);
  }, [slug, event]);

  const recapSlug = event?.recapSlug;
  const refreshAll = useCallback(() => {
    if (!slug) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.event.detail(slug) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.movies.list(slug) });
    void invalidateMyNights(queryClient);
    void invalidateWatched(queryClient);
    void queryClient.invalidateQueries({ queryKey: MOVIE_NIGHTS_KEY });
    if (recapSlug) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.event.recap(recapSlug) });
    }
  }, [slug, recapSlug, queryClient]);

  const offlineVotes = useOfflineVoteReplay({
    slug,
    onReplayed: refreshAll,
    serverReachedAt: Math.max(eventQuery.dataUpdatedAt, moviesQuery.dataUpdatedAt),
  });

  return {
    slug,
    eventQuery,
    event,
    moviesQuery,
    movies,
    participant,
    setParticipant,
    actionError,
    setActionError,
    refreshAll,
    liveConnected: live.connected,
    livePresence: live.presence,
    showingOfflineCopy,
    offlineVoteOutcome: offlineVotes.outcome,
    dismissOfflineVoteOutcome: offlineVotes.dismiss,
  };
}
