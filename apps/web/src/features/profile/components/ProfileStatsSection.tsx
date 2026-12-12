import { lazy, Suspense } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { Plus } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import { useTranslation } from '@/shared/i18n';
import { buttonClass } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import type { UserStats } from '@/features/profile/api/userStatsApi';
import { shownGenres } from '@/features/profile/lib/profileActivity';
import styles from './ProfileStatsSection.module.css';

const ProfileRhythm = lazy(() => import('./ProfileRhythm'));
const ProfileGenres = lazy(() => import('./ProfileGenres'));

const HEADING_ID = 'profile-stats-heading';

interface Props {
  stats: UserStats;
  isOwnProfile?: boolean;
}

export default function ProfileStatsSection({ stats, isOwnProfile = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const hasAnyData = stats.eventsCreated + stats.eventsJoined > 0 || stats.moviesProposed > 0;
  const hasRhythm = stats.dailyActivity.some((point) => point.count > 0);
  const hasGenres = shownGenres(stats.favoriteGenres, stats.moviesProposed).length > 0;
  const invitesOwner = isOwnProfile && !hasAnyData;
  if (!hasRhythm && !hasGenres && !invitesOwner) return null;

  return (
    <section className={styles.stats} aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} className={styles.title}>
        {t('profile.stats.title')}
      </h2>

      {invitesOwner ? (
        <div className={styles.empty}>
          <p className={styles.emptyText}>{t('profile.stats.emptyOwner')}</p>
          <Link to={ROUTES.createEvent} className={buttonClass({ variant: 'primary' })}>
            <Plus size={ICON_SIZE.lg} aria-hidden />
            {t('profile.stats.createEvent')}
          </Link>
        </div>
      ) : (
        <div className={clsx(styles.charts, hasRhythm && hasGenres && styles.chartsPair)}>
          <Suspense fallback={null}>
            {hasRhythm && <ProfileRhythm points={stats.dailyActivity} />}
            {hasGenres && (
              <ProfileGenres genres={stats.favoriteGenres} moviesProposed={stats.moviesProposed} />
            )}
          </Suspense>
        </div>
      )}
    </section>
  );
}
