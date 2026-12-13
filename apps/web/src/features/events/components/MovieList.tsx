import { useRef, type ReactNode } from 'react';
import type { MovieData } from '@/shared/types/movie';
import type { RatingScale } from '@/shared/types/theme';
import { useTranslation } from '@/shared/i18n';
import { EventMovieCard } from '@/features/events/components/EventMovieCard';
import { EventMovieRow, EventMovieRowHeader } from '@/features/events/components/EventMovieRow';
import { MovieTable } from '@/features/movies/components/MovieTable';
import type { MovieCardSelection } from '@/features/events/components/eventMovieCardParts';
import { useFlipList } from '@/shared/hooks/useFlipList';
import { useMovieListLife } from '@/features/events/hooks/useMovieListLife';
import styles from './MovieList.module.css';
import type { ParticipantFaces } from '@/features/events/lib/participantFaces';

export type MovieRowSortKey =
  | 'title'
  | 'createdAt'
  | 'voteAverage'
  | 'duration'
  | 'score'
  | 'availability'
  | 'seen'
  | 'releaseDate';

interface MovieListProps {
  movies: MovieData[];
  slug: string;
  participantId: string | null;
  canVote?: boolean;
  participantPseudo: string | null;
  isFinished: boolean;
  wheelLocked?: boolean;
  isHost?: boolean;
  onVote: (movieId: string, value: 1 | -1) => Promise<void>;
  onRemove: (movie: MovieData) => void;
  onRemoveNote?: (movie: MovieData) => void;
  refresh: () => void;
  onActionError: (message: string) => void;
  participantAvatars?: ParticipantFaces;
  participantAvatarsByPseudo?: ParticipantFaces;
  ratingScale?: RatingScale;
  ratingOf?: (movie: MovieData) => number | null;
  letterboxdRatings?: boolean;
  viewMode?: 'grid' | 'list';
  isInWatchlist?: (movie: MovieData) => boolean;
  onToggleWatchlist?: (movie: MovieData) => void;
  onToggleWheelExclusion?: (movie: MovieData) => void;
  selection?: MovieCardSelection;
  winnerMovieIds?: string[];
  voteQuotaLockedHint?: string | null;
  isMobile: boolean;
  showRank?: boolean;
  showHeader?: boolean;
  sortBy?: MovieRowSortKey;
  sortDir?: 'asc' | 'desc';
  onSetSort?: (key: MovieRowSortKey) => void;
  hidesAddedOrder?: boolean;
  voteErrors?: Record<string, { message: string }>;
  onRetryVote?: (movieId: string) => void;
  emptyState?: ReactNode;
}

export default function MovieList({
  movies,
  slug,
  participantId,
  canVote,
  participantPseudo,
  isFinished,
  wheelLocked = false,
  isHost = false,
  onVote,
  onRemove,
  onRemoveNote,
  refresh,
  onActionError,
  participantAvatars,
  participantAvatarsByPseudo,
  ratingScale,
  ratingOf,
  letterboxdRatings = false,
  viewMode = 'list',
  isInWatchlist,
  onToggleWatchlist,
  onToggleWheelExclusion,
  selection,
  winnerMovieIds,
  voteQuotaLockedHint = null,
  isMobile,
  showRank = false,
  showHeader = true,
  sortBy,
  sortDir,
  onSetSort,
  hidesAddedOrder = false,
  voteErrors,
  onRetryVote,
  emptyState = null,
}: Readonly<MovieListProps>) {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);
  useFlipList(
    listRef,
    movies.map((m) => m.id)
  );
  useMovieListLife(listRef, movies, participantId);

  if (movies.length === 0) return emptyState;

  const winners = winnerMovieIds ?? [];
  const winnerRankOf = (movieId: string) => {
    const index = winners.indexOf(movieId);
    if (index < 0 || winners.length < 2) return undefined;
    return index + 1;
  };

  const listRanks = new Map<string, number>();
  let nextRank = 0;
  for (const m of movies) {
    if (winners.includes(m.id)) continue;
    nextRank += 1;
    listRanks.set(m.id, nextRank);
  }

  const commonCardProps = (m: MovieData) => ({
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
    participantAvatars,
    participantAvatarsByPseudo,
    ratingScale,
    shownRating: ratingOf ? ratingOf(m) : m.voteAverage,
    letterboxdRatings,
    isInWatchlist: isInWatchlist?.(m),
    onToggleWatchlist,
    onToggleWheelExclusion,
    selection,
    isWinner: winners.includes(m.id),
    winnerRank: winnerRankOf(m.id),
    voteLockedHint: voteQuotaLockedHint && m.myVote == null ? voteQuotaLockedHint : undefined,
    voteError: voteErrorFor(m.id),
    t,
  });

  function voteErrorFor(movieId: string) {
    const error = voteErrors?.[movieId];
    return error ? { message: error.message, onRetry: () => onRetryVote?.(movieId) } : undefined;
  }

  if (viewMode === 'list' && !isMobile) {
    return (
      <MovieTable
        listRef={listRef}
        header={
          showHeader && sortBy && sortDir && onSetSort ? (
            <EventMovieRowHeader
              columns={[
                { key: 'title', label: t('movies.list.columnTitle') },
                {
                  key: 'createdAt',
                  label: t(
                    hidesAddedOrder
                      ? 'movies.list.columnShuffledOrder'
                      : 'movies.list.columnAddedOrder'
                  ),
                },
                { key: 'voteAverage', label: t('movies.list.columnTmdbVote') },
                { key: 'duration', label: t('movies.list.columnDuration') },
                { key: 'releaseDate', label: t('movies.list.columnReleaseDate') },
                { key: 'availability', label: t('movies.watchProviders.columnLabel') },
                { key: 'seen', label: t('movies.seen.columnLabel') },
                { key: 'score', label: t('movies.list.columnScore') },
              ]}
              filmLabel={t('movies.list.columnFilm')}
              filmSortAriaLabel={t('movies.list.sortFilmAria')}
              sortBy={sortBy}
              sortDir={sortDir}
              onSetSort={onSetSort}
            />
          ) : null
        }
      >
        {movies.map((m, i) => {
          return (
            <EventMovieRow
              key={m.id}
              {...commonCardProps(m)}
              eager={i < 3}
              rank={showRank ? listRanks.get(m.id) : undefined}
            />
          );
        })}
      </MovieTable>
    );
  }

  return (
    <ul ref={listRef} className={styles.grid}>
      {movies.map((m, i) => {
        return <EventMovieCard key={m.id} {...commonCardProps(m)} eager={i < 3} />;
      })}
    </ul>
  );
}
