import { memo } from 'react';
import clsx from 'clsx';
import { Film, Star } from 'lucide-react';
import { MovieCardKebab, WatchlistBadge } from '@/features/movies/components/movieCardParts';
import { CardCornerRank } from '@/features/movies/components/LetterboxdRank';
import EventProviderLogos from '@/features/events/components/EventProviderLogos';
import {
  CardNote,
  CardProposerFooter,
  CardSelectionOverlay,
  noteRemoveAction,
  PosterDetailsTrigger,
  ScoreBlock,
  VoteBar,
  VoteCounts,
  VoteErrorNotice,
  WinnerRibbon,
  type MovieVoteError,
  isSelectable,
  useMovieCardState,
  type MovieCardCommonProps,
  OutOfTheDrawChip,
  OutOfTheDrawNote,
} from '@/features/events/components/eventMovieCardParts';
import ContentWarningChips from '@/features/movies/components/ContentWarningChips';
import { warningsBesideAgeLimit } from '@/features/movies/utils/contentWarnings';
import SeenButton from '@/features/events/components/SeenButton';
import {
  MovieReactionErrorNotice,
  MovieReactionPicker,
  MovieReactionPills,
} from '@/features/events/components/MovieReactions';
import AvatarStack from '@/shared/components/AvatarStack';
import Card from '@/shared/components/Card';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useNarrowerThan } from '@/shared/hooks/useNarrowerThan';
import type { Translate } from '@/shared/i18n';
import type { MovieData, MovieReactionKind } from '@/shared/types/movie';
import cardPartsStyles from './eventMovieCardParts.module.css';
import styles from './EventMovieCard.module.css';
import motion from '@/shared/components/motion.module.css';
import type { ParticipantFaces } from '@/features/events/lib/participantFaces';

const VOTE_LABELS_MIN_BAR_WIDTH = 300;
const VOTE_LABELS_MIN_BAR_WIDTH_WITH_PICKER = 370;
const PICKER_MIN_BAR_WIDTH = 280;

function CardPoster({
  src,
  srcSet,
  eager,
}: Readonly<{ src: string | null | undefined; srcSet?: string; eager: boolean }>) {
  if (!src) {
    return (
      <div className={styles.posterPlaceholder} aria-hidden>
        <Film size={ICON_SIZE.xl} />
      </div>
    );
  }
  return (
    <img
      src={src}
      srcSet={srcSet}
      sizes="104px"
      alt=""
      className={styles.poster}
      width={104}
      height={156}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
    />
  );
}

type CardState = ReturnType<typeof useMovieCardState>;

function CardFacts({
  m,
  s,
  letterboxdRatings,
  t,
}: Readonly<{ m: MovieData; s: CardState; letterboxdRatings: boolean; t: Translate }>) {
  return (
    <p className={styles.facts}>
      {m.year ? <span>{m.year}</span> : null}
      {s.runtimeLabel ? <span title={t('movies.list.runtimeTitle')}>{s.runtimeLabel}</span> : null}
      {s.voteValue ? (
        <span
          className={styles.rating}
          title={t(
            letterboxdRatings ? 'movies.list.letterboxdVoteTitle' : 'movies.list.tmdbVoteTitle'
          )}
        >
          <Star aria-hidden size={ICON_SIZE.xs} className={styles.star} />
          {s.voteValue}
        </span>
      ) : null}
      {m.mediaType === 'tv' ? <span className={styles.tag}>{t('movies.list.tvBadge')}</span> : null}
    </p>
  );
}

function CardSeenPeople({
  m,
  avatarsByPseudo,
  t,
}: Readonly<{ m: MovieData; avatarsByPseudo?: ParticipantFaces; t: Translate }>) {
  const seenPeople = (m.seenByPseudos ?? []).map((pseudo) => ({
    key: pseudo,
    pseudo,
    avatarId: avatarsByPseudo?.[pseudo]?.avatarId ?? '',
    frame: avatarsByPseudo?.[pseudo]?.frame,
  }));
  return (
    <>
      {seenPeople.length > 0 ? (
        <AvatarStack
          people={seenPeople}
          max={3}
          size="sm"
          ariaLabel={t('movies.seen.seenByAria', {
            names: seenPeople.map((p) => p.pseudo).join(', '),
          })}
        />
      ) : (
        <span className={styles.nobody}>{t('movies.card.nobody')}</span>
      )}
    </>
  );
}

function CardReactions({
  m,
  s,
  participantPseudo,
  withPicker,
  inert,
  t,
}: Readonly<{
  m: MovieData;
  s: CardState;
  participantPseudo: string | null;
  withPicker: boolean;
  inert: boolean;
  t: Translate;
}>) {
  if (!m.reactions?.length && !s.reactions.failed && !withPicker) return null;
  const toggle = s.canAct ? (kind: MovieReactionKind) => void s.reactions.toggle(kind) : undefined;
  return (
    <div className={styles.reactions} inert={inert}>
      <div className={styles.reactionsRow}>
        <MovieReactionPills
          title={m.title}
          reactions={m.reactions}
          viewerPseudo={participantPseudo}
          onToggle={toggle}
          t={t}
        />
        {withPicker && toggle ? (
          <MovieReactionPicker
            title={m.title}
            reactions={m.reactions}
            onToggle={toggle}
            compact
            t={t}
          />
        ) : null}
      </div>
      {s.reactions.failed ? (
        <MovieReactionErrorNotice title={m.title} onRetry={() => void s.reactions.retry()} t={t} />
      ) : null}
    </div>
  );
}

export interface EventMovieCardProps extends MovieCardCommonProps {
  voteError?: MovieVoteError;
}

export const EventMovieCard = memo(function EventMovieCard({
  movie: m,
  slug,
  participantId,
  canVote,
  participantPseudo,
  isFinished,
  wheelLocked,
  isHost,
  onVote,
  onRemove,
  onRemoveNote,
  refresh,
  onActionError,
  t,
  participantAvatars,
  participantAvatarsByPseudo,
  ratingScale,
  shownRating,
  letterboxdRatings = false,
  eager = false,
  isInWatchlist,
  onToggleWatchlist,
  onToggleWheelExclusion,
  selection,
  isWinner = false,
  winnerRank,
  voteLockedHint,
  voteError,
}: Readonly<EventMovieCardProps>) {
  const s = useMovieCardState({
    movie: m,
    slug,
    participantId,
    canVote,
    participantPseudo,
    isFinished,
    wheelLocked,
    isHost,
    participantAvatars,
    ratingScale,
    shownRating,
    refresh,
    onRemove,
    onActionError,
    t,
  });
  const bar = useNarrowerThan<HTMLDivElement>(
    s.canAct ? VOTE_LABELS_MIN_BAR_WIDTH_WITH_PICKER : VOTE_LABELS_MIN_BAR_WIDTH
  );
  const pickerInBar = bar.width === null || bar.width >= PICKER_MIN_BAR_WIDTH;

  const excluded = !!m.excludedFromWheel;
  const selecting = isSelectable(m, selection) && !excluded;

  return (
    <Card
      as="li"
      padding="none"
      elevation="sm"
      data-flip-key={m.id}
      className={clsx(
        motion.flashable,
        styles.card,
        isWinner && styles.cardWinner,
        excluded && cardPartsStyles.excluded,
        selecting && cardPartsStyles.selectable
      )}
    >
      <OutOfTheDrawNote m={m} t={t} />
      {selecting && selection ? (
        <CardSelectionOverlay movie={m} selection={selection} t={t} />
      ) : null}
      <div className={styles.top} inert={selecting}>
        <div className={styles.posterCol}>
          <CardPoster src={s.posterSrc} srcSet={s.posterSrcSet} eager={eager} />
          <PosterDetailsTrigger
            hasDetails={s.hasDetails}
            onOpen={() => s.openDetails()}
            title={m.title}
            t={t}
          />
          <WatchlistBadge inWatchlist={isInWatchlist} t={t} />
          <CardCornerRank tmdbId={m.tmdbId ?? 0} mediaType={m.mediaType} />
          <WinnerRibbon isWinner={isWinner} winnerRank={winnerRank} t={t} />
        </div>
        <div className={styles.info}>
          <h3 className={styles.title} title={m.title}>
            {m.title}
          </h3>
          <CardFacts m={m} s={s} letterboxdRatings={letterboxdRatings} t={t} />
          <ContentWarningChips warnings={warningsBesideAgeLimit(m)} size="sm" />
          <OutOfTheDrawChip m={m} t={t} />
          <div className={styles.offers}>
            <span className={styles.fieldLabel}>{t('movies.watchProviders.columnLabel')}</span>
            <EventProviderLogos
              providers={m.watchProviders}
              slots={4}
              title={m.title}
              watchPageUrl={m.tmdbWatchPageUrl}
              onOpenDetails={() => s.openDetails()}
            />
          </div>
        </div>
      </div>

      <dl className={styles.fields} inert={selecting}>
        <div className={styles.field}>
          <dt className={styles.fieldLabel}>{t('movies.card.proposedByLabel')}</dt>
          <dd className={styles.fieldValue}>
            <CardProposerFooter s={s} m={m} t={t} />
          </dd>
        </div>
        <div className={styles.field}>
          <dt className={styles.fieldLabel}>{t('movies.list.columnScore')}</dt>
          <dd className={styles.fieldValue}>
            <ScoreBlock m={m} t={t} inline />
          </dd>
        </div>
        <div className={styles.field}>
          <dt className={styles.fieldLabel}>{t('movies.seen.columnLabel')}</dt>
          <dd className={styles.fieldValue}>
            <CardSeenPeople m={m} avatarsByPseudo={participantAvatarsByPseudo} t={t} />
          </dd>
        </div>
      </dl>

      <CardReactions
        m={m}
        s={s}
        participantPseudo={participantPseudo}
        withPicker={s.canAct && !pickerInBar}
        inert={selecting}
        t={t}
      />

      {voteError || m.pitchNote || s.noteEditing ? (
        <div className={styles.note} inert={selecting} data-testid="movie-card-note">
          {voteError && !s.noteEditing ? (
            <VoteErrorNotice voteError={voteError} title={m.title} t={t} />
          ) : (
            <CardNote
              s={s}
              m={m}
              slug={slug}
              participantId={participantId}
              refresh={refresh}
              onActionError={onActionError}
              lines={2}
              t={t}
            />
          )}
        </div>
      ) : null}

      <div ref={bar.ref} className={styles.bar} inert={selecting}>
        {s.canVote ? (
          <VoteBar
            m={m}
            onVote={onVote}
            t={t}
            lockedHint={voteLockedHint}
            framed
            showLabels={!bar.narrow}
          />
        ) : (
          <VoteCounts m={m} t={t} />
        )}
        {s.canAct && pickerInBar ? (
          <MovieReactionPicker
            title={m.title}
            reactions={m.reactions}
            onToggle={(kind) => void s.reactions.toggle(kind)}
            t={t}
          />
        ) : null}
        <span className={styles.spacer} />
        {s.canAct ? (
          <SeenButton
            m={m}
            iMarkedSeen={s.iMarkedSeen}
            automatic={s.seenAutomatically}
            seenPending={s.seenPending}
            onToggle={() => void s.handleToggleSeen()}
            framed
            t={t}
          />
        ) : null}
        <MovieCardKebab
          movie={m}
          card={s}
          slotClassName={styles.kebabSlot ?? ''}
          remove={s.kebabRemove}
          removeNote={noteRemoveAction(m, s.canRemove, onRemoveNote, t)}
          isInWatchlist={isInWatchlist}
          onToggleWatchlist={onToggleWatchlist}
          onToggleWheelExclusion={onToggleWheelExclusion}
          alwaysVisible
          t={t}
        />
      </div>
    </Card>
  );
});
