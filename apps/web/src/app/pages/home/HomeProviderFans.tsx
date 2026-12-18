import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useTranslation } from '@/shared/i18n';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { ROUTES } from '@/app/routes';
import MoviePreviewRow, { MoviePreviewRail } from '@/features/movies/components/MoviePreviewRow';
import PosterFan from '@/features/movies/components/PosterFan';
import StreamingPlatformLogo from '@/features/movies/components/StreamingPlatformLogo';
import {
  SHOWCASE_STALE_TIME,
  fetchMovieShowcase,
  showcaseQueryKey,
  type ShowcaseProvider,
  type ShowcaseQuery,
} from '@/features/movies/api/showcaseApi';
import { PROVIDER_KEYS, PROVIDER_LABEL_KEYS } from '@/features/movies/showcaseSections';
import { posterStackSources } from '@/features/movies/utils/posterStack';
import { discoverQuery, hasHomeFilters, homeFiltersSearch } from './homeFilters';
import type { ProviderFansRowPlan } from './homeFeedPlan';
import { useHeadingWords } from './useHeadingWords';
import fanStyles from './HomeThemeFans.module.css';
import styles from './HomeProviderFans.module.css';

const FULL_FAN = 3;
const SKELETON_FANS = PROVIDER_KEYS.length;

function providerQuery(plan: ProviderFansRowPlan, provider: ShowcaseProvider): ShowcaseQuery {
  return hasHomeFilters(plan.filters)
    ? discoverQuery({ ...plan.filters, provider })
    : { section: 'provider', provider };
}

export default function HomeProviderFans({ plan }: Readonly<{ plan: ProviderFansRowPlan }>) {
  const { t } = useTranslation();
  const words = useHeadingWords();
  const results = useQueries({
    queries: PROVIDER_KEYS.map((provider) => {
      const query = providerQuery(plan, provider);
      return {
        queryKey: showcaseQueryKey(query),
        queryFn: ({ signal }: { signal: AbortSignal }) => fetchMovieShowcase(query, signal),
        staleTime: SHOWCASE_STALE_TIME,
      };
    }),
  });
  if (results.some((result) => result.isPending)) {
    return (
      <MoviePreviewRow heading={plan.heading(words)}>
        <SkeletonScreen label={t('showcase.loading')}>
          <div className={fanStyles.skeletonRow}>
            {Array.from({ length: SKELETON_FANS }, (_, index) => (
              <Skeleton key={index} variant="block" height="var(--space-24)" />
            ))}
          </div>
        </SkeletonScreen>
      </MoviePreviewRow>
    );
  }
  const fans = PROVIDER_KEYS.flatMap((provider, index) => {
    const posters = posterStackSources(
      (results[index]?.data?.items ?? []).map((item) => item.posterPath)
    );
    return posters.length >= FULL_FAN ? [{ provider, posters }] : [];
  });
  if (fans.length < 2) return null;

  return (
    <MoviePreviewRow heading={plan.heading(words)}>
      <MoviePreviewRail size="fan" itemCount={fans.length}>
        {fans.map(({ provider, posters }) => (
          <li key={provider}>
            <Link
              to={`${ROUTES.home}${homeFiltersSearch({ ...plan.filters, provider })}`}
              className={fanStyles.themeLink}
            >
              <PosterFan layout="spread" srcs={posters} className={fanStyles.fan} />
              <span className={styles.name}>
                <StreamingPlatformLogo provider={provider} />
                <span className="visually-hidden">{t(PROVIDER_LABEL_KEYS[provider])}</span>
              </span>
            </Link>
          </li>
        ))}
      </MoviePreviewRail>
    </MoviePreviewRow>
  );
}
