import {
  lazy,
  Suspense,
  useCallback,
  useMemo,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react';
import { Film, Plus } from 'lucide-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useIdlePrefetch } from '@/shared/hooks/useIdlePrefetch';
import { MOVIES_HEADING_ID } from '@/features/events/joinedAnnouncement';
import { useHistoryEntryState } from '@/shared/hooks/useHistoryEntryState';
import { MOVIE_PAGE_CHUNKS } from '@/app/moviePageChunk';
import { useWheelExclusionToggle } from '@/features/events/hooks/useNightMovieActions';
import { canToggleWheel, isNightHost } from '@/features/events/lib/nightRules';
import type { EventData } from '@/features/events/types';
import type { MovieData } from '@/shared/types/movie';
import MovieList, { type MovieRowSortKey } from '@/features/events/components/MovieList';
import SortControl from '@/features/movies/components/SortControl';
import {
  LETTERBOXD_TO_RATING,
  useLetterboxdRatings,
} from '@/features/movies/hooks/useLetterboxdRating';
import type { MovieCardSelection } from '@/features/events/components/eventMovieCardParts';
import EmptyState from '@/shared/components/EmptyState';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import EventActionErrorBanner from '@/features/events/pages/event-detail/EventActionErrorBanner';
import EventInviteCard from '@/features/events/pages/event-detail/EventInviteCard';
import VoteLimitDialog from '@/features/events/components/VoteLimitDialog';
import { SkeletonScreen, Skeleton } from '@/shared/components/Skeleton';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useEventMovieVoting } from './useEventMovieVoting';
import { useEventWatchlistToggle } from './useEventWatchlistToggle';
import styles from './EventMoviesSection.module.css';
import Chip from '@/shared/components/Chip';
import { imposedThemeOf } from '@/features/events/lib/imposedTheme';

const loadProposeMovieDialog = () => import('@/features/events/components/ProposeMovieDialog');
const ProposeMovieDialog = lazy(loadProposeMovieDialog);
const ADD_MOVIE_CHUNKS = [loadProposeMovieDialog, ...MOVIE_PAGE_CHUNKS];
const TABLE_COLUMNS_MIN_WIDTH_QUERY = '(max-width: 63.9375rem)';

function useMoviesLayout(viewMode: 'grid' | 'list') {
  const isMobile = useIsMobile();
  const tooNarrowForColumns = useMediaQuery(TABLE_COLUMNS_MIN_WIDTH_QUERY);
  const layout: 'grid' | 'list' = isMobile ? 'list' : viewMode;
  return {
    isMobile,
    layout,
    compactRows: isMobile || (layout === 'list' && tooNarrowForColumns),
  };
}

const DEFAULT_SORT_DIRECTION: Record<MovieRowSortKey, 'asc' | 'desc'> = {
  title: 'asc',
  score: 'desc',
  voteAverage: 'desc',
  duration: 'asc',
  createdAt: 'asc',
  availability: 'desc',
  seen: 'desc',
  releaseDate: 'desc',
};

function pinWinnersFirst(movies: MovieData[], winnerMovieIds?: string[]): MovieData[] {
  const ids = winnerMovieIds ?? [];
  if (ids.length === 0) return movies;
  const byId = new Map(movies.map((m) => [m.id, m]));
  const pinned = ids.map((id) => byId.get(id)).filter((m): m is MovieData => m !== undefined);
  if (pinned.length === 0) return movies;
  const pinnedIds = new Set(pinned.map((m) => m.id));
  return [...pinned, ...movies.filter((m) => !pinnedIds.has(m.id))];
}

type RatingOf = (movie: MovieData) => number | null;

const tmdbRating: RatingOf = (movie) => movie.voteAverage ?? null;

function compareMovies(
  a: MovieData,
  b: MovieData,
  sortBy: MovieRowSortKey,
  ratingOf: RatingOf
): number {
  switch (sortBy) {
    case 'title':
      return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    case 'score':
      return a.score - b.score;
    case 'voteAverage': {
      const va = ratingOf(a) ?? 0;
      const vb = ratingOf(b) ?? 0;
      return va - vb;
    }
    case 'duration': {
      const ra = a.runtimeMinutes ?? Infinity;
      const rb = b.runtimeMinutes ?? Infinity;
      return ra - rb;
    }
    case 'createdAt':
      return (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
    case 'availability':
      return (a.watchProviders?.length ?? 0) - (b.watchProviders?.length ?? 0);
    case 'seen':
      return (a.seenCount ?? 0) - (b.seenCount ?? 0);
    case 'releaseDate':
      return (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '');
  }
}

function unratedLast(
  a: MovieData,
  b: MovieData,
  sortBy: MovieRowSortKey,
  ratingOf: RatingOf
): number {
  if (sortBy !== 'voteAverage') return 0;
  const aUnrated = ratingOf(a) === null;
  if (aUnrated === (ratingOf(b) === null)) return 0;
  return aUnrated ? 1 : -1;
}

function sortMovies(
  movies: MovieData[],
  sortBy: MovieRowSortKey,
  sortDir: 'asc' | 'desc',
  hidesAddedOrder: boolean,
  ratingOf: RatingOf
) {
  if (hidesAddedOrder && sortBy === 'createdAt')
    return sortDir === 'desc' ? [...movies].reverse() : [...movies];
  const dir = sortDir === 'desc' ? -1 : 1;
  return [...movies].sort(
    (a, b) => unratedLast(a, b, sortBy, ratingOf) || compareMovies(a, b, sortBy, ratingOf) * dir
  );
}

export type EventMoviesSectionProps = {
  slug: string;
  event: EventData;
  participant: { participantId: string; pseudo: string } | null;
  movies: MovieData[];
  moviesQuery: Pick<
    UseQueryResult<MovieData[]>,
    'data' | 'isPending' | 'isError' | 'isSuccess' | 'error' | 'refetch'
  >;
  actionError: string | null;
  onDismissActionError: () => void;
  setActionError: (message: string | null) => void;
  refreshAll: () => void;
  onRequestRemove: (movie: MovieData) => void;
  onRequestRemoveNote?: (movie: MovieData) => void;
  viewMode: 'grid' | 'list';
  selection?: MovieCardSelection;
  addMovieOpen: boolean;
  onAddMovieOpenChange: (open: boolean) => void;
  addMovieTriggerRef: RefObject<HTMLButtonElement | null>;
  winnerMovieIds?: string[];
  isFull?: boolean;
  offline?: boolean;
  wheelLocked?: boolean;
};

function emptyStateMessageKey(input: {
  isParticipant: boolean;
  isFull: boolean;
  hostAlone: boolean;
}):
  | 'movies.list.emptyHostAlone'
  | 'movies.list.emptyParticipant'
  | 'movies.list.emptyVisitor'
  | 'movies.list.emptyVisitorFull' {
  if (input.hostAlone) return 'movies.list.emptyHostAlone';
  if (input.isParticipant) return 'movies.list.emptyParticipant';
  return input.isFull ? 'movies.list.emptyVisitorFull' : 'movies.list.emptyVisitor';
}

function isHostAlone(event: EventData, offline: boolean): boolean {
  if (!isNightHost(event) || event.isFinished || offline) return false;
  return (event.participantCount ?? event.participants?.length ?? 0) <= 1;
}

const DEFAULT_MOVIE_SORT: { by: MovieRowSortKey; dir: 'asc' | 'desc' } = {
  by: 'score',
  dir: 'desc',
};

function isMovieSort(value: unknown): value is typeof DEFAULT_MOVIE_SORT {
  if (typeof value !== 'object' || value === null) return false;
  const { by, dir } = value as Record<string, unknown>;
  return (
    typeof by === 'string' &&
    Object.hasOwn(DEFAULT_SORT_DIRECTION, by) &&
    (dir === 'asc' || dir === 'desc')
  );
}

function useMovieSort() {
  const [sort, setSortState] = useHistoryEntryState(
    'eventMovies.sort',
    DEFAULT_MOVIE_SORT,
    isMovieSort
  );
  const setSort = useCallback(
    (key: MovieRowSortKey) => {
      setSortState((current) =>
        current.by === key
          ? { by: key, dir: current.dir === 'asc' ? 'desc' : 'asc' }
          : { by: key, dir: DEFAULT_SORT_DIRECTION[key] }
      );
    },
    [setSortState]
  );
  return { sortBy: sort.by, sortDir: sort.dir, setSort };
}

function useNightRatingOf(movies: MovieData[], letterboxdRatings: boolean): RatingOf {
  const ratings = useLetterboxdRatings(movies, letterboxdRatings);
  return useMemo(() => {
    if (!letterboxdRatings) return tmdbRating;
    return (movie) => {
      const rating = movie.mediaType === 'tv' ? undefined : ratings.get(movie.tmdbId);
      return rating ? rating.average * LETTERBOXD_TO_RATING : null;
    };
  }, [letterboxdRatings, ratings]);
}

type SharedMovieListProps = Omit<
  ComponentProps<typeof MovieList>,
  'movies' | 'emptyState' | 'showRank' | 'showHeader' | 'sortBy' | 'sortDir' | 'onSetSort'
>;

type VoteQuota = { used: number; max: number } | null;

function voteQuotaFor(
  maxVotes: number | null,
  hasParticipant: boolean,
  isFinished: boolean,
  used: number
): VoteQuota {
  if (maxVotes === null || !hasParticipant || isFinished) return null;
  return { used, max: maxVotes };
}

function lockedVoteQuotaHint(
  quota: { used: number; max: number } | null,
  t: Translate
): string | null {
  if (!quota || quota.used < quota.max) return null;
  return pluralizeCount(
    quota.max,
    'movies.list.voteQuotaLockedOne',
    'movies.list.voteQuotaLockedMany',
    t,
    { max: quota.max }
  );
}

export default function EventMoviesSection({
  slug,
  event,
  participant,
  movies,
  moviesQuery,
  actionError,
  onDismissActionError,
  setActionError,
  refreshAll,
  onRequestRemove,
  onRequestRemoveNote,
  viewMode,
  selection,
  addMovieOpen,
  onAddMovieOpenChange,
  addMovieTriggerRef,
  winnerMovieIds,
  isFull = false,
  offline = false,
  wheelLocked = false,
}: Readonly<EventMoviesSectionProps>) {
  const isFinished = !!event.isFinished;
  const hidesAddedOrder = !!event.config?.anonymousProposals;
  const { user } = useAuth();
  const ratingScale = user?.ratingScale;
  const { t } = useTranslation();
  const { isMobile, layout, compactRows } = useMoviesLayout(viewMode);
  useIdlePrefetch(ADD_MOVIE_CHUNKS);
  const { sortBy, sortDir, setSort: handleSetSort } = useMovieSort();
  const { isInWatchlist, toggleWatchlist } = useEventWatchlistToggle(!!user, setActionError);
  const {
    voteErrors,
    voteLimitReached,
    dismissVoteLimit,
    handleVote,
    handleRetryVote,
    submitVote,
  } = useEventMovieVoting({
    slug,
    participant,
    movies,
    voteErrorsInline: true,
    setActionError,
  });
  const maxVotes = event.config?.maxVotesPerParticipant ?? null;
  const votesUsed = useMemo(() => movies.filter((m) => m.myVote != null).length, [movies]);
  const voteQuota = voteQuotaFor(maxVotes, !!participant, isFinished, votesUsed);
  const voteQuotaLockedHint = lockedVoteQuotaHint(voteQuota, t);

  const clearActionError = useCallback(() => setActionError(null), [setActionError]);
  const toggleWheelExclusion = useWheelExclusionToggle({
    slug,
    refresh: refreshAll,
    onError: setActionError,
    onActionStart: clearActionError,
  });
  const handleToggleWheelExclusion = useCallback(
    (m: MovieData) => {
      void toggleWheelExclusion(m);
    },
    [toggleWheelExclusion]
  );

  const handleActionError = useCallback((msg: string) => setActionError(msg), [setActionError]);

  const closeAddMovie = useCallback(() => {
    onAddMovieOpenChange(false);
    requestAnimationFrame(() => addMovieTriggerRef.current?.focus());
  }, [onAddMovieOpenChange, addMovieTriggerRef]);

  const ratingOf = useNightRatingOf(movies, !!event.config?.letterboxdRatings);
  const sortedMovies = useMemo(
    () => sortMovies(movies, sortBy, sortDir, hidesAddedOrder, ratingOf),
    [movies, sortBy, sortDir, hidesAddedOrder, ratingOf]
  );
  const inWheelMovies = useMemo(
    () =>
      pinWinnersFirst(
        sortedMovies.filter((m) => !m.excludedFromWheel),
        winnerMovieIds
      ),
    [sortedMovies, winnerMovieIds]
  );
  const excludedMovies = useMemo(
    () => sortedMovies.filter((m) => m.excludedFromWheel),
    [sortedMovies]
  );

  const participantAvatars = useMemo(
    () =>
      Object.fromEntries(
        (event.participants ?? []).filter((p) => p.avatarId).map((p) => [p.id, p.avatarId!])
      ),
    [event.participants]
  );
  const participantAvatarsByPseudo = useMemo(
    () =>
      Object.fromEntries(
        (event.participants ?? []).filter((p) => p.avatarId).map((p) => [p.pseudo, p.avatarId!])
      ),
    [event.participants]
  );

  const sortOptions = [
    { key: 'title' as const, label: t('movies.list.sortTitle') },
    {
      key: 'createdAt' as const,
      label: t(hidesAddedOrder ? 'movies.list.sortShuffled' : 'movies.list.sortAddedAt'),
    },
    { key: 'score' as const, label: t('movies.list.sortScore') },
    { key: 'voteAverage' as const, label: t('movies.list.sortTmdbVote') },
    { key: 'duration' as const, label: t('movies.list.sortDuration') },
    { key: 'availability' as const, label: t('movies.list.sortAvailability') },
    { key: 'seen' as const, label: t('movies.list.sortSeen') },
    { key: 'releaseDate' as const, label: t('movies.list.sortReleaseDate') },
  ];

  const moviesLoaded = moviesQuery.data !== undefined;
  const showSortControl = moviesLoaded && (layout === 'grid' || compactRows) && movies.length > 1;
  const canAddFromEmptyState = !!participant && !addMovieOpen && !offline;
  const hostAlone = isHostAlone(event, offline);
  const emptyState = isFinished ? null : (
    <EmptyState
      icon={<Film size={ICON_SIZE['3xl']} aria-hidden />}
      title={t('movies.list.emptyTitle')}
      message={t(emptyStateMessageKey({ isParticipant: !!participant, isFull, hostAlone }))}
      actions={
        canAddFromEmptyState ? (
          <Button type="button" variant="primary" onClick={() => onAddMovieOpenChange(true)}>
            <Plus size={ICON_SIZE.md} aria-hidden />
            {t('movies.search.label')}
          </Button>
        ) : null
      }
    />
  );

  const sharedListProps: SharedMovieListProps = {
    slug,
    hidesAddedOrder,
    participantId: participant?.participantId ?? null,
    canVote: !isFinished,
    participantPseudo: participant?.pseudo ?? null,
    isFinished,
    wheelLocked,
    isHost: isNightHost(event),
    onActionError: handleActionError,
    onVote: handleVote,
    onRemove: onRequestRemove,
    onRemoveNote: onRequestRemoveNote,
    refresh: refreshAll,
    participantAvatars,
    participantAvatarsByPseudo,
    ratingScale,
    ratingOf,
    letterboxdRatings: !!event.config?.letterboxdRatings,
    viewMode: layout,
    isMobile: compactRows,
    isInWatchlist: user ? isInWatchlist : undefined,
    onToggleWatchlist: user ? toggleWatchlist : undefined,
    onToggleWheelExclusion: canToggleWheel({ isHost: isNightHost(event), isFinished, wheelLocked })
      ? handleToggleWheelExclusion
      : undefined,
    voteErrors,
    onRetryVote: handleRetryVote,
    selection,
    winnerMovieIds,
    voteQuotaLockedHint,
  };

  return (
    <section className="section section-movies" aria-labelledby={MOVIES_HEADING_ID}>
      <h2 id={MOVIES_HEADING_ID} className="visually-hidden" tabIndex={-1}>
        {t('movies.list.sectionLabel')}
      </h2>
      {!isFinished && participant && addMovieOpen && (
        <Suspense fallback={null}>
          <ProposeMovieDialog
            open
            onClose={closeAddMovie}
            slug={slug}
            eventName={event.title}
            participant={participant}
            movies={movies}
            onChanged={refreshAll}
            onVote={submitVote}
            allowSeries={!!event.config?.allowSeries}
            maxProposals={event.config?.maxProposalsPerParticipant ?? null}
            anonymous={!!event.config?.anonymousProposals}
            maxAgeRating={event.config?.maxAgeRating ?? null}
            imposedTheme={imposedThemeOf(event.config)}
            groupId={event.config?.groupId ?? null}
          />
        </Suspense>
      )}
      {actionError && (
        <EventActionErrorBanner message={actionError} onDismiss={onDismissActionError} />
      )}
      {hostAlone ? <EventInviteCard slug={slug} title={event.title} /> : null}

      {moviesQuery.isPending && !moviesQuery.isError && (
        <SkeletonScreen label={t('movies.list.loadingPlaceholder')} className={styles.loadingState}>
          <Skeleton variant="block" height={48} className={styles.skeletonHeader} />
          <Skeleton variant="block" height={90} className={styles.skeletonRow} />
          <Skeleton variant="block" height={90} className={styles.skeletonRow} />
          <Skeleton variant="block" height={90} className={styles.skeletonRow} />
        </SkeletonScreen>
      )}

      {showSortControl && (
        <div className={styles.sectionHeader}>
          <SortControl
            sortOptions={sortOptions}
            sortBy={sortBy}
            sortDir={sortDir}
            onSetSort={handleSetSort}
            sortLabel={t('movies.list.sortLabel')}
            sortMenuAriaLabel={t('movies.list.sortLabel')}
            sortDirectionAscLabel={t('events.myEvents.sortDirectionAsc')}
            sortDirectionDescLabel={t('events.myEvents.sortDirectionDesc')}
            isMobile={isMobile}
          />
        </div>
      )}

      {moviesLoaded && voteQuota ? (
        <output className={styles.voteQuota}>
          <Chip tone={voteQuotaLockedHint ? 'primary' : 'default'} data-testid="vote-quota">
            {t('movies.list.voteQuota', { used: voteQuota.used, max: voteQuota.max })}
          </Chip>
        </output>
      ) : null}

      {moviesLoaded && (
        <EventMovieLists
          inWheelMovies={inWheelMovies}
          excludedMovies={excludedMovies}
          listProps={sharedListProps}
          emptyState={emptyState}
          showRank={sortBy === 'score' && sortDir === 'desc' && !isFinished}
          sortBy={sortBy}
          sortDir={sortDir}
          onSetSort={handleSetSort}
        />
      )}

      <VoteLimitDialog open={voteLimitReached} maxVotes={maxVotes} onClose={dismissVoteLimit} />
    </section>
  );
}

function EventMovieLists({
  inWheelMovies,
  excludedMovies,
  listProps,
  emptyState,
  showRank,
  sortBy,
  sortDir,
  onSetSort,
}: Readonly<{
  inWheelMovies: MovieData[];
  excludedMovies: MovieData[];
  listProps: SharedMovieListProps;
  emptyState: ReactNode;
  showRank: boolean;
  sortBy: MovieRowSortKey;
  sortDir: 'asc' | 'desc';
  onSetSort: (key: MovieRowSortKey) => void;
}>) {
  const { t } = useTranslation();
  return (
    <>
      <div>
        <MovieList
          movies={inWheelMovies}
          {...listProps}
          emptyState={emptyState}
          showRank={showRank}
          showHeader
          sortBy={sortBy}
          sortDir={sortDir}
          onSetSort={onSetSort}
        />
      </div>
      {excludedMovies.length > 0 && (
        <>
          <div className={styles.wheelDivider}>
            <span className={styles.wheelDividerLabel}>{t('movies.list.excludedGroupLabel')}</span>
            <span className={styles.wheelDividerCount}>{excludedMovies.length}</span>
            <span className={styles.wheelDividerLine} aria-hidden />
          </div>
          <div>
            <MovieList movies={excludedMovies} {...listProps} showHeader={false} />
          </div>
        </>
      )}
    </>
  );
}
