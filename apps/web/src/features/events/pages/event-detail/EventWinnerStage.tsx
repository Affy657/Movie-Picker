import { useCallback, useMemo } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { ROUTES, withReturnTo } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { markRatingPrompted } from '@/features/events/api/eventsApi';
import { isRatingOpen, useRatingLink } from '@/features/events/hooks/useRatingLink';
import type { EventData } from '@/features/events/types';
import { buttonClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { queryKeys } from '@/shared/hooks/queryKeys';
import { useTranslation } from '@/shared/i18n';
import type { MovieData } from '@/shared/types/movie';
import EventWinnerSummary, { type WinnerRatingContext } from './EventWinnerSummary';
import { useEventMovieRating } from './useEventMovieRating';
import { declaringEntryOrigin } from '@/shared/analytics/entryOrigin';
import { participantFacesById } from '@/features/events/lib/participantFaces';

type Props = {
  slug: string;
  event: EventData;
  winners: MovieData[];
  participant: { participantId: string; pseudo: string } | null;
  refreshAll: () => void;
  holdRatingPrompt: boolean;
};

export function isWinnerStageShown(
  winners: MovieData[],
  wheel: { manualMode: boolean; removalMode: boolean }
): boolean {
  return winners.length > 0 && !wheel.manualMode && !wheel.removalMode;
}

function useWinnerRating({
  slug,
  event,
  winners,
  participant,
  refreshAll,
  holdRatingPrompt,
}: Props): WinnerRatingContext {
  const { user, guest } = useAuth();
  const canRate = !!user || !!guest;
  const movieRating = useEventMovieRating({ slug, participant, refreshAll });
  const queryClient = useQueryClient();
  const signedInParticipantId = canRate ? (participant?.participantId ?? null) : null;
  const rememberPrompted = useCallback(() => {
    queryClient.setQueryData<EventData>(queryKeys.event.detail(slug), (cached) =>
      cached ? { ...cached, ratingPromptDue: false } : cached
    );
    markRatingPrompted(slug).catch(() => undefined);
  }, [queryClient, slug]);
  const ratingLink = useRatingLink(
    winners,
    signedInParticipantId,
    isRatingOpen(event),
    !!event.ratingPromptDue,
    rememberPrompted
  );
  return {
    scale: user?.ratingScale ?? 'five',
    participants: event.participants ?? [],
    currentParticipantId: signedInParticipantId,
    error: movieRating.error,
    onSave: movieRating.save,
    onClear: movieRating.clear,
    autoOpenMovieId: holdRatingPrompt ? null : ratingLink.movieId,
    onAutoOpen: ratingLink.consume,
    signInHref: canRate
      ? undefined
      : (movieId) => withReturnTo(ROUTES.login, ROUTES.eventDetailRating(slug, movieId)),
    hostYourOwnHref: event.isFinished && !participant ? hostYourOwnHref(!!user) : undefined,
  };
}

export function hostYourOwnHref(signedIn: boolean): string {
  if (signedIn) return ROUTES.createEvent;
  return withReturnTo(ROUTES.register, declaringEntryOrigin(ROUTES.createEvent, 'event'));
}

export default function EventWinnerStage({
  slug,
  event,
  winners,
  participant,
  refreshAll,
  holdRatingPrompt,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const rating = useWinnerRating({
    slug,
    event,
    winners,
    participant,
    refreshAll,
    holdRatingPrompt,
  });
  const participantAvatars = useMemo(
    () => participantFacesById(event.participants),
    [event.participants]
  );
  return (
    <EventWinnerSummary
      winners={winners}
      isFinished={!!event.isFinished || event.lifecycle === 'pending'}
      ratingOpen={isRatingOpen(event)}
      date={event.date}
      participantAvatars={participantAvatars}
      rating={rating}
      nightSlug={event.slug}
      letterboxdRatings={!!event.config?.letterboxdRatings}
      action={
        event.isFinished && event.recapSlug ? (
          <Link
            to={ROUTES.nightRecap(event.recapSlug)}
            className={buttonClass({ variant: 'ghost' })}
          >
            {t('events.recap.viewRecap')}
            <ArrowRight size={ICON_SIZE.sm} aria-hidden />
          </Link>
        ) : undefined
      }
    />
  );
}
