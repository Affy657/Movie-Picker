import { useId } from 'react';
import { Target } from 'lucide-react';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import {
  describeImposedTheme,
  imposedThemeOf,
  type ImposedTheme,
} from '@/features/events/lib/imposedTheme';
import styles from './EventImposedThemeBanner.module.css';

type EventImposedThemeBannerProps = {
  config: { imposedTheme?: ImposedTheme | null } | null | undefined;
  onEdit?: () => void;
};

export default function EventImposedThemeBanner({
  config,
  onEdit,
}: Readonly<EventImposedThemeBannerProps>) {
  const { t, locale } = useTranslation();
  const titleId = useId();
  const theme = imposedThemeOf(config);
  if (!theme) return null;

  return (
    <section className={styles.root} aria-labelledby={titleId}>
      <span className={styles.iconWrap} aria-hidden>
        <Target size={ICON_SIZE.sm} />
      </span>
      <div className={styles.body}>
        <h2 id={titleId} className={styles.kicker}>
          {t('events.imposedTheme.label')}
        </h2>
        <p className={styles.value}>{describeImposedTheme(theme, t, locale)}</p>
      </div>
      {onEdit ? (
        <Button variant="ghost" size="sm" onClick={onEdit} className={styles.edit}>
          {t('events.imposedTheme.edit')}
        </Button>
      ) : null}
    </section>
  );
}
