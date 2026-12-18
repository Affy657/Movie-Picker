import { useEffect, useMemo, useRef } from 'react';
import type { MovieLibraryActions } from '@/features/movies/components/MovieBrowseCard';
import { useHistoryEntryState } from '@/shared/hooks/useHistoryEntryState';
import type { TitleSummary } from '@/shared/types/movie';
import { FIRST_LOT_SIZE, LOT_SIZE, type HomeRowPlan } from './homeFeedPlan';
import type { HomeFilters } from './homeFilters';
import { HomeFeedContext } from './homeFeedContext';
import {
  GridFeedRow,
  LetterboxdFeedRow,
  PersonalFeedRow,
  ShowcaseFeedRow,
  TopTenFeedRow,
} from './HomeFeedRows';
import HomeSpotlight from './HomeSpotlight';
import HomeProviderFans from './HomeProviderFans';
import HomeThemeFans from './HomeThemeFans';
import HomeCollectionsRow from './HomeCollectionsRow';
import HomeRowWhenNear from './HomeRowWhenNear';
import styles from './HomeFeed.module.css';

const FIRST_EAGER_COUNT = 3;
const ROWS_BUILT_AT_ONCE = 2;
const LOAD_AHEAD_MARGIN = '150% 0px';
const MAX_RESTORED_ROWS = FIRST_LOT_SIZE + 6 * LOT_SIZE;

interface HomeFeedProps {
  plan: readonly HomeRowPlan[];
  library: MovieLibraryActions;
  openDetails: (item: TitleSummary) => void;
  filters: HomeFilters;
  changeFilters: (filters: HomeFilters) => void;
}

function isRowCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= FIRST_LOT_SIZE &&
    value <= MAX_RESTORED_ROWS
  );
}

function FeedRow({ row, eager }: Readonly<{ row: HomeRowPlan; eager: boolean }>) {
  switch (row.kind) {
    case 'showcase':
      return <ShowcaseFeedRow plan={row} />;
    case 'top10':
      return <TopTenFeedRow plan={row} eagerCount={eager ? FIRST_EAGER_COUNT : 0} />;
    case 'watchlist':
    case 'friends':
      return <PersonalFeedRow plan={row} />;
    case 'letterboxd':
      return <LetterboxdFeedRow plan={row} />;
    case 'spotlight':
      return <HomeSpotlight plan={row} />;
    case 'providerFans':
      return <HomeProviderFans plan={row} />;
    case 'themeFans':
      return <HomeThemeFans />;
    case 'sagaFans':
      return <HomeCollectionsRow />;
    case 'grid':
      return <GridFeedRow plan={row} />;
  }
}

function useNextLotWhenNear(
  shown: number,
  total: number,
  setShown: React.Dispatch<React.SetStateAction<number>>
): React.RefObject<HTMLDivElement | null> {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || shown >= total || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown((count) => Math.min(count + LOT_SIZE, total));
        }
      },
      { rootMargin: LOAD_AHEAD_MARGIN }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [shown, total, setShown]);

  return sentinelRef;
}

export default function HomeFeed({
  plan,
  library,
  openDetails,
  filters,
  changeFilters,
}: Readonly<HomeFeedProps>) {
  const [shown, setShown] = useHistoryEntryState('home.feedRows', FIRST_LOT_SIZE, isRowCount);
  const visible = Math.min(shown, plan.length);
  const sentinelRef = useNextLotWhenNear(visible, plan.length, setShown);
  const actions = useMemo(
    () => ({ library, openDetails, filters, changeFilters }),
    [library, openDetails, filters, changeFilters]
  );

  return (
    <HomeFeedContext.Provider value={actions}>
      <div className={styles.feed}>
        {plan.slice(0, visible).map((row, index) =>
          index < ROWS_BUILT_AT_ONCE ? (
            <FeedRow key={row.key} row={row} eager />
          ) : (
            <HomeRowWhenNear key={row.key}>
              <FeedRow row={row} eager={false} />
            </HomeRowWhenNear>
          )
        )}
        {visible < plan.length ? (
          <div
            ref={sentinelRef}
            className={styles.sentinel}
            aria-hidden="true"
            data-testid="home-feed-sentinel"
          />
        ) : null}
      </div>
    </HomeFeedContext.Provider>
  );
}
