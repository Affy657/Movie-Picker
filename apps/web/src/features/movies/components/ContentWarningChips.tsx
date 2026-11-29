import clsx from 'clsx';
import Chip, { type ChipSize, type ChipTone } from '@/shared/components/Chip';
import { useTranslation } from '@/shared/i18n';
import { sortedWarnings, type ContentWarning } from '@/features/movies/utils/contentWarnings';
import styles from './ContentWarningChips.module.css';

const WARNING_TONE: Record<ContentWarning, ChipTone> = {
  adult: 'danger',
  violence: 'warning',
  horror: 'warning',
};

type ContentWarningChipsProps = {
  warnings: readonly ContentWarning[] | null | undefined;
  size?: ChipSize;
  className?: string;
};

export default function ContentWarningChips({
  warnings,
  size = 'md',
  className,
}: Readonly<ContentWarningChipsProps>) {
  const { t } = useTranslation();
  const shown = sortedWarnings(warnings);
  if (shown.length === 0) return null;
  return (
    <ul className={clsx(styles.list, className)} aria-label={t('movies.contentWarnings.label')}>
      {shown.map((warning) => (
        <li key={warning}>
          <Chip tone={WARNING_TONE[warning]} size={size}>
            {t(`movies.contentWarnings.${warning}`)}
          </Chip>
        </li>
      ))}
    </ul>
  );
}
