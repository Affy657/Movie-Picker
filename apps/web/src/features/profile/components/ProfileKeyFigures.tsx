import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { showsStreak } from '@/features/profile/lib/profileActivity';
import ProfileStreakFlame from './ProfileStreakFlame';
import styles from './ProfileKeyFigures.module.css';

interface Props {
  nights: number;
  proposed: number;
  winning: number | null;
  streakWeeks: number;
  proposalsTo: string;
  winningProposalsTo: string;
}

interface Figure {
  key: string;
  value: string;
  label: string;
  to?: string;
  icon?: ReactNode;
}

function FigureBody({ figure }: Readonly<{ figure: Figure }>) {
  return (
    <>
      <span className={styles.value}>
        {figure.value}
        {figure.icon}
      </span>{' '}
      <span className={styles.label}>{figure.label}</span>
    </>
  );
}

export default function ProfileKeyFigures({
  nights,
  proposed,
  winning,
  streakWeeks,
  proposalsTo,
  winningProposalsTo,
}: Readonly<Props>) {
  const { t, locale } = useTranslation();
  const integer = new Intl.NumberFormat(locale);
  const figures: Figure[] = [];

  if (nights > 0) {
    figures.push({
      key: 'nights',
      value: integer.format(nights),
      label: pluralizeCount(
        nights,
        'profile.stats.figures.nightsOne',
        'profile.stats.figures.nights',
        t
      ),
    });
  }
  if (proposed > 0) {
    figures.push({
      key: 'proposed',
      value: integer.format(proposed),
      label: pluralizeCount(
        proposed,
        'profile.stats.figures.proposedOne',
        'profile.stats.figures.proposed',
        t
      ),
      to: proposalsTo,
    });
  }
  if (winning != null && winning > 0) {
    figures.push({
      key: 'winning',
      value: integer.format(winning),
      label: pluralizeCount(
        winning,
        'profile.stats.figures.winningOne',
        'profile.stats.figures.winning',
        t
      ),
      to: winningProposalsTo,
    });
  }
  if (showsStreak(streakWeeks)) {
    figures.push({
      key: 'streak',
      value: integer.format(streakWeeks),
      label: t('profile.streak.weeksLabel'),
      icon: <ProfileStreakFlame className={styles.flame} />,
    });
  }

  if (figures.length === 0) return null;

  return (
    <ul className={styles.figures} aria-label={t('profile.stats.figuresLabel')}>
      {figures.map((figure) => (
        <li key={figure.key} className={styles.item}>
          {figure.to ? (
            <Link to={figure.to} className={styles.figureLink}>
              <FigureBody figure={figure} />
            </Link>
          ) : (
            <span className={styles.figure}>
              <FigureBody figure={figure} />
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
