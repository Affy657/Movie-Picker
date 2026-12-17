import { useTranslation } from '@/shared/i18n';
import {
  formatUptime,
  uptimeOf,
  type ServiceHistoryComponent,
  type ServiceHistoryDay,
} from './serviceHistory';
import styles from './ServiceHistory.module.css';

type UptimeLabelProps = Readonly<{
  days: readonly ServiceHistoryDay[];
  component: ServiceHistoryComponent;
}>;

export function UptimeLabel({ days, component }: UptimeLabelProps) {
  const { t, locale } = useTranslation();
  const { ratio, measuredDays } = uptimeOf(days, component);
  if (ratio === null) {
    return <span className={styles.uptime}>{t('serviceStatus.history.noSampleYet')}</span>;
  }
  const percent = formatUptime(ratio, locale);
  let label = percent;
  if (measuredDays === 1) label = t('serviceStatus.history.uptimeOneDay', { percent });
  else if (measuredDays < days.length) {
    label = t('serviceStatus.history.uptimeSince', { percent, count: measuredDays });
  }
  return <strong className={styles.uptime}>{label}</strong>;
}
