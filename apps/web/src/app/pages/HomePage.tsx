import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router';
import PageLayout from '@/shared/components/PageLayout';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { absoluteUrl } from '@/shared/seo/siteMeta';
import { useTranslation } from '@/shared/i18n';
import { toTitleSummary } from '@/shared/utils/titleSummary';
import type { TitleSummary } from '@/shared/types/movie';
import { ROUTES } from '@/app/routes';
import { MOVIE_PAGE_CHUNKS } from '@/app/moviePageChunk';
import { useIdlePrefetch } from '@/shared/hooks/useIdlePrefetch';
import { useHasHoverCapability } from '@/shared/hooks/useHasHoverCapability';
import type { MovieLibraryActions } from '@/features/movies/components/MovieBrowseCard';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import {
  useWatchlistToggle,
  type WatchlistToggleItem,
} from '@/features/library/hooks/useWatchlistToggle';
import ProposeToEventModal from '@/features/events/components/ProposeToEventModal';
import { useOpenMoviePage } from '@/features/movies/hooks/useOpenMoviePage';
import { hasSessionHint } from '@/features/auth/session-hint';
import HomeHero from './home/HomeHero';
import VisitorHero from './home/VisitorHero';
import ProfileResumeCard from './home/ProfileResumeCard';
import HomeFeed from './home/HomeFeed';
import HomeFilterBar from './home/HomeFilterBar';
import { planFilteredFeed, planHomeFeed } from './home/homeFeedPlan';
import {
  hasHomeFilters,
  homeFiltersSearch,
  readHomeFilters,
  type HomeFilters,
} from './home/homeFilters';
import { useHeadingWords } from './home/useHeadingWords';
import {
  useFriendsWatchedRow,
  useRecommendationSeeds,
  useWatchlistRow,
} from './home/usePersonalRows';
import styles from './HomePage.module.css';

function useFilteredTitle(filters: HomeFilters): string {
  const words = useHeadingWords();
  return [
    filters.genre === undefined ? null : words.genre(filters.genre),
    filters.theme ? words.theme(filters.theme) : null,
    filters.provider ? words.provider(filters.provider) : null,
    filters.decade ? words.decade(filters.decade) : null,
  ]
    .filter(Boolean)
    .join(', ');
}

function usePlannedFeed(filters: HomeFilters, personalEnabled: boolean, waitForAccount: boolean) {
  const [day] = useState(() => new Date());
  const filtered = hasHomeFilters(filters);
  const personal = personalEnabled && !filtered;
  const watchlist = useWatchlistRow(personal);
  const friends = useFriendsWatchedRow(personal);
  const { seeds, isPending: seedsPending } = useRecommendationSeeds(personal);
  const hasWatchlist = watchlist.items.length > 0;
  const hasFriends = friends.items.length > 0;
  const settled = !waitForAccount && !watchlist.isPending && !friends.isPending && !seedsPending;
  return useMemo(() => {
    if (filtered) return planFilteredFeed(filters, day);
    return settled ? planHomeFeed(day, { seeds, hasWatchlist, hasFriends }) : null;
  }, [filtered, filters, day, settled, seeds, hasWatchlist, hasFriends]);
}

function useTopOnFilterChange(search: string): void {
  const navigationType = useNavigationType();
  const previous = useRef(search);
  useLayoutEffect(() => {
    if (previous.current === search) return;
    previous.current = search;
    if (navigationType !== 'POP') window.scrollTo(0, 0);
  }, [search, navigationType]);
}

export default function HomePage() {
  const { t } = useTranslation();
  const { user, isLoading } = useAuth();
  const { search } = useLocation();
  const navigate = useNavigate();
  const openMoviePage = useOpenMoviePage();
  useIdlePrefetch(MOVIE_PAGE_CHUNKS);
  useTopOnFilterChange(search);
  const [proposeTarget, setProposeTarget] = useState<WatchlistToggleItem | null>(null);

  usePageSeo({
    title: t('home.seoTitle'),
    description: t('home.seoDescription'),
    canonical: absoluteUrl(ROUTES.home),
    ogType: 'website',
  });

  const isAuthenticated = !!user;
  const showVisitorHero = !isAuthenticated && (!isLoading || !hasSessionHint());
  const hasHover = useHasHoverCapability();
  const watchlist = useWatchlistToggle(isAuthenticated);
  const library = useMemo<MovieLibraryActions>(
    () => ({
      hasHover,
      isLoggedIn: isAuthenticated,
      has: watchlist.has,
      toggle: watchlist.toggle,
      propose: setProposeTarget,
    }),
    [hasHover, isAuthenticated, watchlist.has, watchlist.toggle]
  );

  const filters = useMemo(() => readHomeFilters(new URLSearchParams(search)), [search]);
  const filtered = hasHomeFilters(filters);
  const filteredTitle = useFilteredTitle(filters);
  const plan = usePlannedFeed(filters, isAuthenticated, isLoading && hasSessionHint());

  const changeFilters = useCallback(
    (next: HomeFilters) => void navigate(`${ROUTES.home}${homeFiltersSearch(next)}`),
    [navigate]
  );
  const openDetails = useCallback(
    (item: TitleSummary) => openMoviePage(toTitleSummary(item)),
    [openMoviePage]
  );

  return (
    <PageLayout className={styles.home}>
      {filtered ? null : (
        <>
          {showVisitorHero ? <VisitorHero /> : <HomeHero />}
          {user ? <ProfileResumeCard user={user} /> : null}
        </>
      )}

      <div className={styles.filters}>
        <HomeFilterBar filters={filters} onChange={changeFilters} />
        {filtered ? <h1 className={styles.filteredTitle}>{filteredTitle}</h1> : null}
      </div>

      {watchlist.error ? (
        <p className="error" role="alert">
          {watchlist.error}
        </p>
      ) : null}

      {plan ? (
        <HomeFeed
          key={homeFiltersSearch(filters)}
          plan={plan}
          library={library}
          openDetails={openDetails}
          filters={filters}
          changeFilters={changeFilters}
        />
      ) : (
        <div className={styles.feedPending} aria-hidden="true" />
      )}

      {proposeTarget ? (
        <ProposeToEventModal open movie={proposeTarget} onClose={() => setProposeTarget(null)} />
      ) : null}
    </PageLayout>
  );
}
