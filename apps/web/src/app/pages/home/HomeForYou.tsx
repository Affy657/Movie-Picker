import { useEffect, useId, useState } from 'react';
import { Skeleton } from '@/shared/components/Skeleton';
import { Tabs, TabPanel } from '@/shared/components/Tabs';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import type { AddTitleBody, MovieMediaType } from '@/shared/types/movie';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import { ROUTES } from '@/app/routes';
import MoviePreviewRow, { MoviePreviewRail } from '@/features/movies/components/MoviePreviewRow';
import MovieBrowseCard, {
  type MovieLibraryActions,
} from '@/features/movies/components/MovieBrowseCard';
import { useMovieShowcase } from '@/features/movies/hooks/useMovieShowcase';
import type { ShowcaseItem, ShowcaseQuery } from '@/features/movies/api/showcaseApi';
import { ShowcaseRowBody, SkeletonRow } from './HomeShowcaseRow';
import { expectsForYouRow, rememberForYouRow } from './homeLayoutMemory';
import styles from './HomeShowcaseRow.module.css';

export type PersonalRowItem = AddTitleBody;

export interface RecommendationSeed {
  tmdbId: number;
  mediaType?: MovieMediaType;
  title?: string;
}

type ForYouTab = 'watchlist' | 'recommendations' | 'friends';

interface Props {
  watchlist: PersonalRowItem[];
  friends: PersonalRowItem[];
  seed: RecommendationSeed | null;
  isPending: boolean;
  signedIn: boolean;
  eagerCount: number;
  library: MovieLibraryActions;
  onSelectPersonal: (item: PersonalRowItem) => void;
  onSelectShowcase: (item: ShowcaseItem) => void;
}

function PersonalRail({
  items,
  eagerCount,
  library,
  onSelect,
  showListBadge,
}: Readonly<{
  items: PersonalRowItem[];
  eagerCount: number;
  library: MovieLibraryActions;
  onSelect: (item: PersonalRowItem) => void;
  showListBadge: boolean;
}>) {
  return (
    <MoviePreviewRail size="md" itemCount={items.length}>
      {items.map((item, index) => {
        const cardItem = toTitleSummary(item);
        return (
          <MovieBrowseCard
            key={`${cardItem.tmdbId}|${cardItem.mediaType}`}
            item={cardItem}
            eager={index < eagerCount}
            showListBadge={showListBadge}
            hasHover={library.hasHover}
            isLoggedIn={library.isLoggedIn}
            inWatchlist={library.has(cardItem)}
            onToggleWatchlist={() => library.toggle(cardItem)}
            onProposeToEvent={() => library.propose(cardItem)}
            onOpenDetails={() => onSelect(item)}
          />
        );
      })}
    </MoviePreviewRail>
  );
}

function ForYouSkeleton() {
  const { t } = useTranslation();
  return (
    <MoviePreviewRow
      heading={t('showcase.sections.forYouTitle')}
      toolbar={<Skeleton className={styles.tabsSkeleton} />}
    >
      <SkeletonRow label={t('showcase.loading')} />
    </MoviePreviewRow>
  );
}

function tabLabel(tab: ForYouTab, t: Translate): string {
  if (tab === 'watchlist') return t('showcase.sections.watchlistTitle');
  if (tab === 'friends') return t('showcase.sections.friendsTitle');
  return t('showcase.sections.recommendedTab');
}

function rowHeader(
  active: ForYouTab,
  seed: RecommendationSeed | null,
  recommendationCount: number,
  t: Translate
): { subtitle?: string; seeAllTo?: string; seeAllLabel?: string } {
  if (active === 'watchlist') {
    return { seeAllTo: ROUTES.watchlist, seeAllLabel: t('showcase.seeWatchlist') };
  }
  if (active !== 'recommendations' || !seed) return {};
  return {
    subtitle: seed.title
      ? t('showcase.sections.becauseYouLiked', { title: seed.title })
      : undefined,
    seeAllTo:
      recommendationCount > 0
        ? ROUTES.showcaseRecommendations(seed.tmdbId, seed.mediaType)
        : undefined,
    seeAllLabel:
      recommendationCount > 0
        ? pluralizeCount(
            recommendationCount,
            'showcase.seeAllMoviesOne',
            'showcase.seeAllMovies',
            t
          )
        : undefined,
  };
}

export default function HomeForYou({
  watchlist,
  friends,
  seed,
  isPending,
  signedIn,
  eagerCount,
  library,
  onSelectPersonal,
  onSelectShowcase,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const idBase = useId();
  const [chosen, setChosen] = useState<ForYouTab | null>(null);
  const [expected] = useState(expectsForYouRow);
  const recommendationsQuery: ShowcaseQuery = {
    section: 'recommendations',
    seedTmdbId: seed?.tmdbId,
    seedMediaType: seed?.mediaType,
  };
  const recommendations = useMovieShowcase(recommendationsQuery, seed != null);
  const recommendationCount = recommendations.data?.items.length ?? 0;
  const hasRecommendations =
    seed != null && !(recommendations.isSuccess && recommendationCount === 0);

  const available: ForYouTab[] = [];
  if (watchlist.length > 0) available.push('watchlist');
  if (hasRecommendations) available.push('recommendations');
  if (friends.length > 0) available.push('friends');

  const [first] = available;
  const shown = first !== undefined;

  useEffect(() => {
    if (signedIn && !isPending) rememberForYouRow(shown);
  }, [signedIn, isPending, shown]);

  if (isPending) return expected ? <ForYouSkeleton /> : null;
  if (!first) return null;

  const active = chosen && available.includes(chosen) ? chosen : first;

  const header = rowHeader(active, seed, recommendationCount, t);

  return (
    <MoviePreviewRow
      heading={t('showcase.sections.forYouTitle')}
      subtitle={header.subtitle}
      seeAllTo={header.seeAllTo}
      seeAllLabel={header.seeAllLabel}
      toolbar={
        <Tabs<ForYouTab>
          idBase={idBase}
          tabs={available.map((key) => ({ key, label: tabLabel(key, t) }))}
          active={active}
          onChange={setChosen}
          ariaLabel={t('showcase.forYouLabel')}
          variant="chip"
          className={styles.tabs}
        />
      }
    >
      <TabPanel idBase={idBase} tabKey={active} active className={styles.panel}>
        {active === 'recommendations' ? (
          <ShowcaseRowBody
            query={recommendationsQuery}
            eagerCount={eagerCount}
            library={library}
            onSelect={onSelectShowcase}
          />
        ) : (
          <PersonalRail
            items={active === 'watchlist' ? watchlist : friends}
            showListBadge={active !== 'watchlist'}
            eagerCount={eagerCount}
            library={library}
            onSelect={onSelectPersonal}
          />
        )}
      </TabPanel>
    </MoviePreviewRow>
  );
}
