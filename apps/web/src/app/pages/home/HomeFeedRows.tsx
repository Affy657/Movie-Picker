import { useId } from 'react';
import { Link } from 'react-router';
import { Film } from 'lucide-react';
import Button from '@/shared/components/Button';
import EmptyState from '@/shared/components/EmptyState';
import InlineError from '@/shared/components/InlineError';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { useTranslation } from '@/shared/i18n';
import type { TitleSummary } from '@/shared/types/movie';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import MoviePreviewRow, {
  MoviePreviewRail,
  type MoviePreviewRowSize,
} from '@/features/movies/components/MoviePreviewRow';
import MovieBrowseCard from '@/features/movies/components/MovieBrowseCard';
import PosterFan from '@/features/movies/components/PosterFan';
import { posterStackSources } from '@/features/movies/utils/posterStack';
import { useMovieShowcase } from '@/features/movies/hooks/useMovieShowcase';
import {
  useLetterboxdTop,
  useLetterboxdTopPreview,
} from '@/features/movies/hooks/useLetterboxdTop';
import type { ShowcaseItem } from '@/features/movies/api/showcaseApi';
import { hasHomeFilters, matchesHomeFilters } from './homeFilters';
import type {
  GridRowPlan,
  LetterboxdRowPlan,
  PersonalRowPlan,
  RailFormat,
  ShowcaseRowPlan,
  TopTenRowPlan,
} from './homeFeedPlan';
import { useHomeFeedActions } from './homeFeedContext';
import { useHeadingWords } from './useHeadingWords';
import { useFriendsWatchedRow, useWatchlistRow } from './usePersonalRows';
import styles from './HomeFeed.module.css';

export const MIN_ROW_ITEMS = 6;
const RAIL_LIMIT = 20;
const TOP_COUNT = 10;
const GRID_LIMIT = 40;
const SKELETON_CARDS = 7;

const RAIL_SIZE: Record<RailFormat, MoviePreviewRowSize> = {
  large: 'lg',
  medium: 'md',
  small: 'sm',
};

interface RailEntry {
  title: TitleSummary;
  rank?: number;
  letterboxdRank?: number;
}

function entriesOf(items: readonly ShowcaseItem[], numbered = false): RailEntry[] {
  return items.map((item, index) => ({
    title: toTitleSummary(item),
    rank: numbered ? (item.rank ?? index + 1) : undefined,
  }));
}

function SkeletonBody() {
  const { t } = useTranslation();
  return (
    <SkeletonScreen label={t('showcase.loading')}>
      <ul className={styles.skeletonRail}>
        {Array.from({ length: SKELETON_CARDS }, (_, index) => (
          <li key={index}>
            <Skeleton variant="poster" />
          </li>
        ))}
      </ul>
    </SkeletonScreen>
  );
}

function ErrorBody({ onRetry }: Readonly<{ onRetry: () => void }>) {
  const { t } = useTranslation();
  return (
    <InlineError
      message={t('showcase.error')}
      retryLabel={t('showcase.retry')}
      onRetry={onRetry}
      messageRole="status"
    />
  );
}

function CoverTile({
  heading,
  to,
  entries,
}: Readonly<{ heading: string; to: string; entries: readonly RailEntry[] }>) {
  return (
    <li className={styles.coverItem}>
      <Link to={to} className={styles.cover}>
        <PosterFan
          layout="spread"
          srcs={posterStackSources(entries.map((entry) => entry.title.posterPath))}
          className={styles.coverFan}
        />
        <span className={styles.coverName}>{heading}</span>
      </Link>
    </li>
  );
}

function RailBody({
  heading,
  seeAllTo,
  entries,
  size,
  cover = false,
  eagerCount = 0,
}: Readonly<{
  heading: string;
  seeAllTo?: string;
  entries: readonly RailEntry[];
  size: MoviePreviewRowSize;
  cover?: boolean;
  eagerCount?: number;
}>) {
  const { library, openDetails } = useHomeFeedActions();
  const showCover = cover && !!seeAllTo;
  return (
    <MoviePreviewRail size={size} itemCount={entries.length + (showCover ? 1 : 0)}>
      {showCover ? <CoverTile heading={heading} to={seeAllTo} entries={entries} /> : null}
      {entries.map(({ title, rank, letterboxdRank }, index) => (
        <MovieBrowseCard
          key={`${title.tmdbId}|${title.mediaType}`}
          item={title}
          rank={rank}
          letterboxdRank={letterboxdRank}
          eager={index < eagerCount}
          hasHover={library.hasHover}
          isLoggedIn={library.isLoggedIn}
          inWatchlist={library.has(title)}
          onToggleWatchlist={() => library.toggle(title)}
          onProposeToEvent={() => library.propose(title)}
          onOpenDetails={() => openDetails(title)}
        />
      ))}
    </MoviePreviewRail>
  );
}

function RowFrame({
  heading,
  seeAllTo,
  children,
}: Readonly<{ heading: string; seeAllTo?: string; children: React.ReactNode }>) {
  const { t } = useTranslation();
  return (
    <MoviePreviewRow
      heading={heading}
      seeAllTo={seeAllTo}
      seeAllLabel={seeAllTo ? t('home.feed.seeAll') : undefined}
    >
      {children}
    </MoviePreviewRow>
  );
}

function FeedRail(props: Readonly<Parameters<typeof RailBody>[0]>) {
  return (
    <RowFrame heading={props.heading} seeAllTo={props.seeAllTo}>
      <RailBody {...props} />
    </RowFrame>
  );
}

export function ShowcaseFeedRow({ plan }: Readonly<{ plan: ShowcaseRowPlan }>) {
  const words = useHeadingWords();
  const heading = plan.heading(words);
  const showcase = useMovieShowcase(plan.query);
  const items = (showcase.data?.items ?? []).slice(0, RAIL_LIMIT);
  if (showcase.isSuccess && items.length < MIN_ROW_ITEMS) return null;
  let body;
  if (showcase.isPending) body = <SkeletonBody />;
  else if (showcase.isError) body = <ErrorBody onRetry={() => void showcase.refetch()} />;
  else {
    body = (
      <RailBody
        heading={heading}
        seeAllTo={plan.seeAllTo}
        entries={entriesOf(items, plan.numbered)}
        size={RAIL_SIZE[plan.format]}
        cover={plan.cover}
      />
    );
  }
  return (
    <RowFrame heading={heading} seeAllTo={showcase.isSuccess ? plan.seeAllTo : undefined}>
      {body}
    </RowFrame>
  );
}

function NoFilmForTheseFilters() {
  const { t } = useTranslation();
  const { changeFilters } = useHomeFeedActions();
  return (
    <EmptyState
      icon={<Film aria-hidden size={ICON_SIZE['2xl']} />}
      title={t('home.feed.emptyTitle')}
      actions={
        <Button variant="secondary" onClick={() => changeFilters({})}>
          {t('home.feed.clearFilters')}
        </Button>
      }
    />
  );
}

export function TopTenFeedRow({
  plan,
  eagerCount,
}: Readonly<{ plan: TopTenRowPlan; eagerCount: number }>) {
  const words = useHeadingWords();
  const { filters } = useHomeFeedActions();
  const heading = plan.heading(words);
  const showcase = useMovieShowcase(plan.query);
  const items = showcase.data?.items ?? [];
  if (showcase.isSuccess && items.length === 0) {
    return hasHomeFilters(filters) ? <NoFilmForTheseFilters /> : null;
  }
  const ranked = items.length >= TOP_COUNT;
  let body;
  if (showcase.isPending) body = <SkeletonBody />;
  else if (showcase.isError) body = <ErrorBody onRetry={() => void showcase.refetch()} />;
  else {
    body = (
      <RailBody
        heading={heading}
        entries={entriesOf(items.slice(0, ranked ? TOP_COUNT : RAIL_LIMIT), ranked)}
        size={ranked ? 'ranked' : 'md'}
        eagerCount={eagerCount}
      />
    );
  }
  return (
    <RowFrame heading={heading} seeAllTo={showcase.isSuccess ? plan.seeAllTo : undefined}>
      {body}
    </RowFrame>
  );
}

export function PersonalFeedRow({ plan }: Readonly<{ plan: PersonalRowPlan }>) {
  const { user } = useAuth();
  const words = useHeadingWords();
  const loggedIn = !!user;
  const watchlist = useWatchlistRow(loggedIn && plan.kind === 'watchlist');
  const friends = useFriendsWatchedRow(loggedIn && plan.kind === 'friends');
  const source = plan.kind === 'watchlist' ? watchlist : friends;
  const filtered = hasHomeFilters(plan.filters);
  const items = source.items.filter((item) => matchesHomeFilters(item, plan.filters));
  if (source.isPending || items.length < (filtered ? MIN_ROW_ITEMS : 1)) return null;
  return (
    <FeedRail
      heading={plan.heading(words)}
      seeAllTo={plan.kind === 'watchlist' ? ROUTES.watchlist : undefined}
      entries={items.map((item) => ({ title: toTitleSummary(item) }))}
      size="md"
    />
  );
}

type LetterboxdQuery = ReturnType<typeof useLetterboxdTop>;

function LetterboxdRail({
  plan,
  top,
}: Readonly<{ plan: LetterboxdRowPlan; top: LetterboxdQuery }>) {
  const words = useHeadingWords();
  const filtered = hasHomeFilters(plan.filters);
  const items = (top.data?.ready ? top.data.items : [])
    .filter((item) => matchesHomeFilters(item, plan.filters))
    .slice(0, filtered ? RAIL_LIMIT : TOP_COUNT);
  if (items.length < (filtered ? MIN_ROW_ITEMS : 1)) return null;
  return (
    <FeedRail
      heading={plan.heading(words)}
      seeAllTo={ROUTES.letterboxdTop}
      entries={items.map((item, index) => ({
        title: toTitleSummary(item),
        letterboxdRank: item.rank ?? index + 1,
      }))}
      size="sm"
    />
  );
}

function FullLetterboxdRow({ plan }: Readonly<{ plan: LetterboxdRowPlan }>) {
  return <LetterboxdRail plan={plan} top={useLetterboxdTop()} />;
}

function PreviewLetterboxdRow({ plan }: Readonly<{ plan: LetterboxdRowPlan }>) {
  return <LetterboxdRail plan={plan} top={useLetterboxdTopPreview()} />;
}

export function LetterboxdFeedRow({ plan }: Readonly<{ plan: LetterboxdRowPlan }>) {
  return hasHomeFilters(plan.filters) ? (
    <FullLetterboxdRow plan={plan} />
  ) : (
    <PreviewLetterboxdRow plan={plan} />
  );
}

export function GridFeedRow({ plan }: Readonly<{ plan: GridRowPlan }>) {
  const words = useHeadingWords();
  const headingId = useId();
  const { library, openDetails } = useHomeFeedActions();
  const showcase = useMovieShowcase(plan.query);
  const items = (showcase.data?.items ?? []).slice(0, GRID_LIMIT);
  if (items.length === 0) return null;
  return (
    <section className={styles.gridSection} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.gridHeading}>
        {plan.heading(words)}
      </h2>
      <ul className={styles.grid}>
        {items.map((item) => {
          const title = toTitleSummary(item);
          return (
            <MovieBrowseCard
              key={`${title.tmdbId}|${title.mediaType}`}
              item={title}
              hasHover={library.hasHover}
              isLoggedIn={library.isLoggedIn}
              inWatchlist={library.has(title)}
              onToggleWatchlist={() => library.toggle(title)}
              onProposeToEvent={() => library.propose(title)}
              onOpenDetails={() => openDetails(title)}
            />
          );
        })}
      </ul>
    </section>
  );
}
