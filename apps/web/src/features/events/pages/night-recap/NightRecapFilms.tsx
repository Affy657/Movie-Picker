import { useMemo } from 'react';
import { Link } from 'react-router';
import { Star } from 'lucide-react';
import EventWinnerSummary from '@/features/events/pages/event-detail/EventWinnerSummary';
import { isRatingOpen } from '@/features/events/hooks/useRatingLink';
import RatingNotes from '@/features/events/components/RatingNotes';
import type { ParticipantRating } from '@/features/events/components/RatingNotes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { ROUTES } from '@/app/routes';
import { buttonClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import type { EventData } from '@/features/events/types';
import type { MovieData } from '@/shared/types/movie';
import type { RatingScale } from '@/shared/types/theme';
import styles from './NightRecap.module.css';
import { participantFacesById } from '@/features/events/lib/participantFaces';

function recapRows(movie: MovieData, event: EventData, myParticipantId: string | null) {
  const byParticipant = new Map((movie.ratings ?? []).map((r) => [r.participantId, r.value]));
  const rows: ParticipantRating[] = (event.participants ?? []).map((p) => ({
    participantId: p.id,
    pseudo: p.pseudo,
    avatarId: p.avatarId ?? null,
    avatarFrame: p.avatarFrame ?? null,
    value: byParticipant.get(p.id) ?? null,
    isSelf: p.id === myParticipantId,
    handle: p.handle,
    isCreator: !!p.isCreator,
  }));
  return [...rows.filter((r) => r.isSelf), ...rows.filter((r) => !r.isSelf)];
}

function RecapRatings({
  movie,
  event,
  myParticipantId,
  scale,
}: Readonly<{
  movie: MovieData;
  event: EventData;
  myParticipantId: string | null;
  scale: RatingScale;
}>) {
  const { t } = useTranslation();
  const rows = recapRows(movie, event, myParticipantId);
  return (
    <RatingNotes
      participants={rows}
      scale={scale}
      alwaysList
      selfAction={
        myParticipantId ? (
          <Link
            to={ROUTES.eventDetailRating(event.slug, movie.id)}
            className={buttonClass({
              variant: 'primary',
              size: 'sm',
              className: styles.rateLink,
            })}
          >
            <Star size={ICON_SIZE.sm} aria-hidden />
            {t('events.recap.rateAction')}
          </Link>
        ) : null
      }
    />
  );
}

export default function NightRecapFilms({
  event,
  winners,
}: Readonly<{ event: EventData; winners: MovieData[] }>) {
  const { user } = useAuth();
  const myParticipantId = event.myParticipant?.id ?? null;
  const scale = user?.ratingScale ?? 'five';
  const isFinished = !!event.isFinished;
  const ratingOpen = isRatingOpen(event);
  const participantAvatars = useMemo(
    () => participantFacesById(event.participants),
    [event.participants]
  );

  return (
    <EventWinnerSummary
      winners={winners}
      isFinished={isFinished}
      ratingOpen={ratingOpen}
      date={event.date}
      participantAvatars={participantAvatars}
      scale={scale}
      letterboxdRatings={!!event.config?.letterboxdRatings}
      renderRating={(movie) => (
        <RecapRatings movie={movie} event={event} myParticipantId={myParticipantId} scale={scale} />
      )}
    />
  );
}
