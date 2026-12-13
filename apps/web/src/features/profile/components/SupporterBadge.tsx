import { Heart } from 'lucide-react';
import Chip from '@/shared/components/Chip';
import Tooltip from '@/shared/components/Tooltip';
import { useTranslation } from '@/shared/i18n';
import styles from './SupporterBadge.module.css';

export default function SupporterBadge({ className }: Readonly<{ className?: string }>) {
  const { t } = useTranslation();

  return (
    <Tooltip
      label={t('profile.supporter.tooltip')}
      focusable
      underline={false}
      className={className}
    >
      <Chip tone="primary" ticket icon={Heart} className={styles.badge}>
        {t('profile.supporter.label')}
      </Chip>
    </Tooltip>
  );
}
