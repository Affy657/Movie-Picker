import { Link } from 'react-router';
import InlineError from '@/shared/components/InlineError';
import { Skeleton, SkeletonScreen } from '@/shared/components/Skeleton';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import MoviePreviewRow, { MoviePreviewRail } from '@/features/movies/components/MoviePreviewRow';
import { useShowcaseThemes } from '@/features/movies/hooks/useMovieShowcase';
import {
  LETTERBOXD_TOP_ENTRY,
  THEME_KEYS,
  THEME_LABEL_KEYS,
  homeThemeEntries,
} from '@/features/movies/showcaseSections';
import type { ShowcaseTheme } from '@/features/movies/api/showcaseApi';
import { posterStackSources } from '@/features/movies/utils/posterStack';
import PosterFan from '@/features/movies/components/PosterFan';
import { LetterboxdDots } from '@/features/movies/components/LetterboxdRank';
import { useLetterboxdTopPreview } from '@/features/movies/hooks/useLetterboxdTop';
import styles from './HomeThemeFans.module.css';

const SKELETON_FANS = 6;
const THEMES_PAGE_COUNT = THEME_KEYS.length + 1;

type HomeFan =
  { kind: 'top'; posters: string[] } | { kind: 'theme'; theme: ShowcaseTheme; posters: string[] };

function useHomeFans() {
  const themes = useShowcaseThemes();
  const top = useLetterboxdTopPreview();
  const topPosters = posterStackSources(
    (top.data?.ready ? top.data.items : []).map((item) => item.posterPath)
  );
  const byTheme = new Map(
    (themes.data ?? []).map((preview) => [
      preview.theme,
      posterStackSources(preview.posters.map((poster) => poster.posterPath)),
    ])
  );
  const fans = homeThemeEntries(new Date()).flatMap((entry): HomeFan[] => {
    if (entry === LETTERBOXD_TOP_ENTRY) {
      return topPosters.length > 0 ? [{ kind: 'top', posters: topPosters }] : [];
    }
    const posters = byTheme.get(entry) ?? [];
    return posters.length > 0 ? [{ kind: 'theme', theme: entry, posters }] : [];
  });
  return { themes, fans, pending: themes.isPending || top.isPending };
}

function FanLink({ fan }: Readonly<{ fan: HomeFan }>) {
  const { t } = useTranslation();
  if (fan.kind === 'top') {
    return (
      <li>
        <Link to={ROUTES.letterboxdTop} className={styles.themeLink}>
          <PosterFan layout="spread" srcs={fan.posters} className={styles.fan} />
          <span className={styles.markedName}>
            <LetterboxdDots />
            {t('letterboxdTop.title')}
          </span>
        </Link>
      </li>
    );
  }
  return (
    <li>
      <Link to={ROUTES.showcaseTheme(fan.theme)} className={styles.themeLink}>
        <PosterFan layout="spread" srcs={fan.posters} className={styles.fan} />
        <span className={styles.name}>{t(THEME_LABEL_KEYS[fan.theme])}</span>
      </Link>
    </li>
  );
}

export default function HomeThemeFans() {
  const { t } = useTranslation();
  const { themes, fans, pending } = useHomeFans();

  if (!pending && themes.isSuccess && fans.length === 0) return null;

  let body;
  if (pending) {
    body = (
      <SkeletonScreen label={t('showcase.loading')}>
        <div className={styles.skeletonRow}>
          {Array.from({ length: SKELETON_FANS }, (_, index) => (
            <Skeleton key={index} variant="block" height="var(--space-24)" />
          ))}
        </div>
      </SkeletonScreen>
    );
  } else if (themes.isError) {
    body = (
      <InlineError
        message={t('showcase.error')}
        retryLabel={t('showcase.retry')}
        onRetry={() => void themes.refetch()}
        messageRole="status"
      />
    );
  } else {
    body = (
      <MoviePreviewRail size="fan" itemCount={fans.length}>
        {fans.map((fan) => (
          <FanLink key={fan.kind === 'top' ? LETTERBOXD_TOP_ENTRY : fan.theme} fan={fan} />
        ))}
      </MoviePreviewRail>
    );
  }

  return (
    <MoviePreviewRow
      heading={t('showcase.sections.themeTitle')}
      subtitle={t('showcase.themeSubtitle')}
      seeAllTo={ROUTES.showcaseThemes}
      seeAllLabel={t('showcase.seeAllThemes', { count: THEMES_PAGE_COUNT })}
    >
      {body}
    </MoviePreviewRow>
  );
}
