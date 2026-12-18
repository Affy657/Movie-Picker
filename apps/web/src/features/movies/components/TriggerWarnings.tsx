import clsx from 'clsx';
import Chip, { type ChipSize } from '@/shared/components/Chip';
import { useTranslation } from '@/shared/i18n';
import { useTriggerWarnings } from '@/features/movies/hooks/useTriggerWarnings';
import type { MovieMediaType } from '@/shared/types/movie';
import styles from './TriggerWarnings.module.css';

export const DOES_THE_DOG_DIE_URL = 'https://www.doesthedogdie.com';

type TriggerWarningsProps = {
  tmdbId: number;
  mediaType: MovieMediaType;
  size?: ChipSize;
  layout?: 'stacked' | 'inline';
  className?: string;
};

export default function TriggerWarnings({
  tmdbId,
  mediaType,
  size = 'md',
  layout = 'stacked',
  className,
}: Readonly<TriggerWarningsProps>) {
  const { t } = useTranslation();
  const warnings = useTriggerWarnings(tmdbId, mediaType);
  if (warnings.length === 0) return null;
  return (
    <div
      className={clsx(
        styles.block,
        size === 'sm' && styles.compact,
        layout === 'inline' && styles.inline,
        className
      )}
    >
      <ul className={styles.list} aria-label={t('movies.triggerWarnings.label')}>
        {warnings.map((warning) => (
          <li key={warning}>
            <Chip tone="default" size={size}>
              {t(`movies.triggerWarnings.${warning}`)}
            </Chip>
          </li>
        ))}
      </ul>
      <a
        className={styles.credit}
        href={DOES_THE_DOG_DIE_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('movies.triggerWarnings.credit')}
      </a>
    </div>
  );
}
