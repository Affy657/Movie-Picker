import { t } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';

const LOCALE_TAG: Record<LocaleCode, string> = { fr: 'fr-FR', en: 'en-GB' };

export function formatAdminTime(instant: string, locale: LocaleCode): string {
  const date = new Date(instant);
  return t(
    'admin.time',
    { hour: String(date.getHours()), minute: String(date.getMinutes()).padStart(2, '0') },
    locale
  );
}

export function formatAdminDay(instant: string, locale: LocaleCode): string {
  const date = new Date(instant);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date);
}

export function formatAdminDayOfMonth(instant: string, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], { day: 'numeric', month: 'short' }).format(
    new Date(instant)
  );
}

export function formatAdminDateTime(instant: string, locale: LocaleCode): string {
  return t(
    'admin.dateTime',
    { date: formatAdminDay(instant, locale), time: formatAdminTime(instant, locale) },
    locale
  );
}

export function isToday(instant: string): boolean {
  return new Date(instant).toDateString() === new Date().toDateString();
}
