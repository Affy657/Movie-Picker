import clsx from 'clsx';
import Chip from '@/shared/components/Chip';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import styles from './LetterboxdRank.module.css';

export function LetterboxdDots() {
  return (
    <span className={styles.dots} aria-hidden>
      <span className={styles.dot} />
      <span className={styles.dot} />
      <span className={styles.dot} />
    </span>
  );
}

export function LetterboxdPosterRank({
  rank,
  corner = false,
}: Readonly<{ rank: number; corner?: boolean }>) {
  const { t } = useTranslation();
  return (
    <span className={clsx(styles.posterRank, corner && styles.posterCorner)}>
      <LetterboxdDots />
      <span aria-hidden>{t('letterboxdTop.rankShort', { rank })}</span>
      <span className="visually-hidden">{t('letterboxdTop.rankLabel', { rank })}</span>
    </span>
  );
}

export function LetterboxdInlineRank({ rank }: Readonly<{ rank: number }>) {
  const { t } = useTranslation();
  return (
    <Chip size="sm" leading={<LetterboxdDots />}>
      <span aria-hidden>{t('letterboxdTop.rankShort', { rank })}</span>
      <span className="visually-hidden">{t('letterboxdTop.rankLabel', { rank })}</span>
    </Chip>
  );
}

export function LetterboxdTopMention({ rank }: Readonly<{ rank: number }>) {
  const { t } = useTranslation();
  return (
    <Chip href={ROUTES.letterboxdTop} size="sm" leading={<LetterboxdDots />}>
      {t('letterboxdTop.filmMention', { rank })}
    </Chip>
  );
}
