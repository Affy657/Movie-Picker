import type { ReactNode } from 'react';
import clsx from 'clsx';
import ShowcaseMovieCard from '@/features/movies/components/ShowcaseMovieCard';
import LibraryMovieRow from '@/features/movies/components/LibraryMovieRow';
import styles from '@/features/movies/components/ShowcaseMovieCard.module.css';
import rowStyles from '@/features/movies/components/LibraryMovieRow.module.css';
import { MovieTableAvailability } from '@/features/movies/components/MovieTable';
import {
  CardKebab,
  ContributorBadge,
  ContributorCell,
  WatchlistBadge,
  type MovieContributor,
} from '@/features/movies/components/movieCardParts';
import { Bookmark, BookmarkCheck, Plus } from 'lucide-react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { Skeleton } from '@/shared/components/Skeleton';
import { useLocale, useTranslation, type Translate } from '@/shared/i18n';
import type { TitleSummary, WatchProviderOffer } from '@/shared/types/movie';
import type { RatingScale } from '@/shared/types/theme';
import { genreLabel } from '@/shared/utils/tmdbGenres';
import { LetterboxdInlineRank, LetterboxdPosterRank } from './LetterboxdRank';
import { useLetterboxdCardRank } from '@/features/movies/hooks/useLetterboxdTop';
import badgeStyles from './MovieBrowseCard.module.css';

const MAX_ROW_GENRES = 3;

export type MovieBrowseCardItem = TitleSummary;

export type MovieAvailability =
  | { status: 'pending' }
  | { status: 'ready'; providers: WatchProviderOffer[]; watchPageUrl: string | null };

export interface MovieLibraryActions {
  hasHover: boolean;
  isLoggedIn: boolean;
  has: (item: MovieBrowseCardItem) => boolean;
  toggle: (item: MovieBrowseCardItem) => void;
  propose: (item: MovieBrowseCardItem) => void;
}

interface MovieBrowseCardProps {
  item: MovieBrowseCardItem;
  layout?: 'grid' | 'row';
  isMobile?: boolean;
  availability?: MovieAvailability;
  hasHover: boolean;
  isLoggedIn: boolean;
  inWatchlist: boolean;
  onToggleWatchlist: () => void;
  onProposeToEvent: () => void;
  onOpenDetails: () => void;
  onOpenAvailability?: () => void;
  removeFromList?: { label: string; ariaLabel: string; onSelect: () => void };
  dimmed?: boolean;
  leadingBadge?: ReactNode;
  ratingScale?: RatingScale;
  meta?: ReactNode;
  eager?: boolean;
  rank?: number;
  letterboxdRank?: number | null;
  showListBadge?: boolean;
  contributor?: MovieContributor | null;
  showCaption?: boolean;
  flipKey?: string;
}

function PosterCaption({ title, year }: Readonly<{ title: string; year?: string }>) {
  return (
    <p className={badgeStyles.caption} aria-hidden>
      <span className={badgeStyles.captionTitle}>{title}</span>
      {year ? <span className={badgeStyles.captionYear}>{year}</span> : null}
    </p>
  );
}

function RowAvailability({
  availability,
  title,
  isMobile,
  onMore,
  t,
}: Readonly<{
  availability: MovieAvailability;
  title: string;
  isMobile: boolean;
  onMore: () => void;
  t: Translate;
}>) {
  if (availability.status === 'pending') {
    return (
      <span className={rowStyles.availabilitySkeleton}>
        <Skeleton className={rowStyles.availabilitySkeletonChip} />
        <Skeleton className={rowStyles.availabilitySkeletonChip} />
      </span>
    );
  }
  const flatrate = availability.providers.filter((p) => p.type === 'flatrate');
  return (
    <MovieTableAvailability
      flatrateProviders={flatrate}
      rentCount={availability.providers.filter((p) => p.type === 'rent').length}
      buyCount={availability.providers.filter((p) => p.type === 'buy').length}
      watchPageUrl={availability.watchPageUrl}
      maxVisible={isMobile ? 1 : 2}
      chipMaxWidth={isMobile ? undefined : '2.75rem'}
      onMoreClick={onMore}
      emptyLabel={t('movies.watchProviders.emptyLabel')}
      title={title}
      t={t}
    />
  );
}

function PosterLibraryActions({
  title,
  inWatchlist,
  onToggleWatchlist,
  onProposeToEvent,
  t,
}: Readonly<{
  title: string;
  inWatchlist: boolean;
  onToggleWatchlist: () => void;
  onProposeToEvent: () => void;
  t: Translate;
}>) {
  return (
    <>
      <IconButton
        ariaLabel={
          inWatchlist
            ? t('watchlist.card.removeActionFor', { title })
            : t('watchlist.card.addActionFor', { title })
        }
        tone="onPoster"
        size="sm"
        className={badgeStyles.posterIconAction}
        onClick={onToggleWatchlist}
      >
        {inWatchlist ? (
          <BookmarkCheck aria-hidden size={ICON_SIZE.sm} />
        ) : (
          <Bookmark aria-hidden size={ICON_SIZE.sm} />
        )}
      </IconButton>
      <Button
        variant="primary"
        size="sm"
        className={badgeStyles.proposeAction}
        aria-label={t('watchlist.card.proposeAria', { title })}
        onClick={onProposeToEvent}
      >
        <Plus aria-hidden size={ICON_SIZE.sm} />
        {t('watchlist.card.proposeShort')}
      </Button>
    </>
  );
}

function useShownLetterboxdRank(
  item: MovieBrowseCardItem,
  given: number | null | undefined
): number | null {
  const cardRank = useLetterboxdCardRank(item);
  return given === undefined ? cardRank : given;
}

function rowBadge(item: MovieBrowseCardItem, topRank: number | null, t: Translate): ReactNode {
  if (item.mediaType === 'tv') {
    return (
      <Chip size="sm" tone="muted">
        {t('movies.list.tvBadge')}
      </Chip>
    );
  }
  return topRank == null ? undefined : <LetterboxdInlineRank rank={topRank} />;
}

function rowGenres(genreIds: number[] | undefined, tmdbLanguage: string): string[] {
  const labels = (genreIds ?? []).map((id) => genreLabel(id, tmdbLanguage));
  return [...new Set(labels)].slice(0, MAX_ROW_GENRES);
}

function BrowseMovieRow({
  item,
  isMobile = false,
  availability,
  hasHover,
  isLoggedIn,
  inWatchlist,
  onToggleWatchlist,
  onProposeToEvent,
  onOpenDetails,
  onOpenAvailability,
  removeFromList,
  dimmed,
  ratingScale,
  eager,
  contributor,
  letterboxdRank,
  flipKey,
}: Readonly<MovieBrowseCardProps>) {
  const { t } = useTranslation();
  const { tmdbLanguage } = useLocale();
  const topRank = useShownLetterboxdRank(item, letterboxdRank);

  const kebab =
    hasHover && !isMobile ? (
      <CardKebab
        title={item.title}
        tmdbId={item.tmdbId}
        mediaType={item.mediaType}
        remove={removeFromList}
        inWatchlist={isLoggedIn ? inWatchlist : undefined}
        onToggleWatchlist={isLoggedIn ? onToggleWatchlist : undefined}
        onProposeToEvent={isLoggedIn ? onProposeToEvent : undefined}
        onViewDetails={onOpenDetails}
        t={t}
      />
    ) : undefined;

  return (
    <LibraryMovieRow
      flipKey={flipKey}
      title={item.title}
      year={item.year}
      posterPath={item.posterPath}
      voteAverage={item.voteAverage}
      ratingScale={ratingScale}
      runtimeMinutes={item.runtimeMinutes}
      genres={rowGenres(item.genreIds, tmdbLanguage)}
      badge={rowBadge(item, topRank, t)}
      availability={
        availability ? (
          <RowAvailability
            availability={availability}
            title={item.title}
            isMobile={isMobile}
            onMore={onOpenAvailability ?? onOpenDetails}
            t={t}
          />
        ) : undefined
      }
      eager={eager}
      isMobile={isMobile}
      onOpenDetails={onOpenDetails}
      kebab={kebab}
      dimmed={dimmed}
      contributor={
        contributor === undefined
          ? undefined
          : contributor && <ContributorCell contributor={contributor} />
      }
    />
  );
}

function BrowseMoviePoster({
  item,
  hasHover,
  isLoggedIn,
  inWatchlist,
  onToggleWatchlist,
  onProposeToEvent,
  onOpenDetails,
  leadingBadge,
  ratingScale,
  meta,
  eager,
  rank,
  showListBadge = true,
  dimmed,
  contributor,
  showCaption = false,
  letterboxdRank,
  flipKey,
}: Readonly<MovieBrowseCardProps>) {
  const { t } = useTranslation();
  const topRank = useShownLetterboxdRank(item, letterboxdRank);
  const isTv = item.mediaType === 'tv';
  const hasBadges = isTv || leadingBadge != null || topRank != null;
  const showWatchlistBadge = showListBadge && isLoggedIn && inWatchlist;

  return (
    <ShowcaseMovieCard
      flipKey={flipKey}
      title={item.title}
      year={item.year}
      posterPath={item.posterPath}
      voteAverage={item.voteAverage}
      ratingScale={ratingScale}
      runtimeMinutes={item.runtimeMinutes}
      meta={meta}
      eager={eager}
      rank={rank}
      rankLabel={rank != null ? t('showcase.rank', { rank }) : undefined}
      dimmed={dimmed}
      onOpenDetails={onOpenDetails}
      caption={showCaption ? <PosterCaption title={item.title} year={item.year} /> : undefined}
      badges={
        hasBadges && (
          <div className={badgeStyles.badgeGroup}>
            {topRank != null && <LetterboxdPosterRank rank={topRank} />}
            {leadingBadge}
            {isTv && (
              <span className={clsx(styles.badge, styles.badgeStacked)}>
                {t('movies.list.tvBadge')}
              </span>
            )}
          </div>
        )
      }
      cornerBadge={
        showWatchlistBadge || contributor ? (
          <>
            <WatchlistBadge inWatchlist={showWatchlistBadge} t={t} />
            {contributor ? <ContributorBadge contributor={contributor} /> : null}
          </>
        ) : undefined
      }
      actions={
        hasHover && isLoggedIn ? (
          <PosterLibraryActions
            title={item.title}
            inWatchlist={inWatchlist}
            onToggleWatchlist={onToggleWatchlist}
            onProposeToEvent={onProposeToEvent}
            t={t}
          />
        ) : undefined
      }
    />
  );
}

export default function MovieBrowseCard(props: Readonly<MovieBrowseCardProps>) {
  return props.layout === 'row' ? <BrowseMovieRow {...props} /> : <BrowseMoviePoster {...props} />;
}
