import clsx from 'clsx';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { DailyActivityPoint } from '@/features/profile/api/userStatsApi';
import { monthlyActivity } from '@/features/profile/lib/profileActivity';
import styles from './ProfileStatsSection.module.css';

interface Props {
  points: readonly DailyActivityPoint[];
}

function spokenCount(label: string, count: number, t: Translate): string {
  if (count === 0) return t('profile.stats.rhythm.countNone', { label });
  if (count === 1) return t('profile.stats.rhythm.countOne', { label });
  return t('profile.stats.rhythm.count', { label, count });
}

export default function ProfileRhythm({ points }: Readonly<Props>) {
  const { t, locale } = useTranslation();
  if (!points.some((point) => point.count > 0)) return null;

  const months = monthlyActivity(points);
  const busiestMonth = Math.max(1, ...months.map((month) => month.count));
  const longMonth = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const monthName = (name: string, partial: boolean) =>
    partial ? t('profile.stats.rhythm.partialMonth', { month: name }) : name;

  return (
    <section className={styles.panel} aria-labelledby="profile-rhythm-heading">
      <h3 id="profile-rhythm-heading" className={styles.panelTitle}>
        {t('profile.stats.rhythm.title')}
      </h3>

      <ol className={styles.months} aria-label={t('profile.stats.rhythm.monthsLabel')}>
        {months.map((month) => {
          const date = new Date(Date.UTC(month.year, month.month, 1));
          const spoken = spokenCount(
            monthName(longMonth.format(date), month.startsMidMonth),
            month.count,
            t
          );
          return (
            <li key={`${month.year}-${month.month}`} className={styles.month}>
              <span className="visually-hidden">
                {month.inProgress
                  ? t('profile.stats.rhythm.inProgress', { label: spoken })
                  : spoken}
              </span>
              <span className={styles.barArea} aria-hidden>
                <span className={styles.monthCount}>{month.count}</span>
                <span
                  className={clsx(
                    styles.bar,
                    month.inProgress && styles.barInProgress,
                    month.count === 0 && styles.barEmpty
                  )}
                  style={{ ['--bar-ratio' as string]: month.count / busiestMonth }}
                />
              </span>
              <span className={styles.monthLabel} aria-hidden>
                {monthName(shortMonth.format(date), month.startsMidMonth)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
