import type { Translate } from '@/shared/i18n';
import { durationPartsOf } from './serviceHistory';

export function formatOutageDuration(totalMinutes: number, t: Translate): string {
  const { hours, minutes } = durationPartsOf(totalMinutes);
  if (hours === 0) return t('serviceStatus.history.minutes', { minutes });
  if (minutes === 0) return t('serviceStatus.history.hours', { hours });
  return t('serviceStatus.history.hoursMinutes', {
    hours,
    minutes: String(minutes).padStart(2, '0'),
  });
}
