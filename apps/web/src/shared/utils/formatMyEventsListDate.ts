import { t } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { eventTimeNeedsZone } from '@/shared/utils/eventScheduled';

const LOCALE_TAG: Record<LocaleCode, string> = {
  fr: 'fr-FR',
  en: 'en-GB',
};

function formatIsoDate(
  isoDate: string,
  locale: LocaleCode,
  style: Pick<Intl.DateTimeFormatOptions, 'weekday' | 'month' | 'year'>
): string | null {
  const parts = isoDate
    .trim()
    .split('-')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts as [number, number, number];
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  const options: Intl.DateTimeFormatOptions = {
    ...style,
    day: 'numeric',
    ...(style.year === undefined && y !== new Date().getFullYear() && { year: 'numeric' }),
  };
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], options).format(dt);
}

export type EventDateParts = {
  weekday: string;
  day: string;
  month: string;
};

export function eventDateParts(isoDate: string, locale: LocaleCode): EventDateParts | null {
  const parts = isoDate
    .trim()
    .split('-')
    .map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts as [number, number, number];
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  const tag = LOCALE_TAG[locale];
  return {
    weekday: new Intl.DateTimeFormat(tag, { weekday: 'short' }).format(dt),
    day: String(dt.getDate()),
    month: new Intl.DateTimeFormat(tag, { month: 'short' }).format(dt),
  };
}

export function formatMyEventsListDate(isoDate: string, locale: LocaleCode): string {
  return formatIsoDate(isoDate, locale, { weekday: 'short', month: 'short' }) ?? isoDate.trim();
}

export function formatShortDate(isoDate: string, locale: LocaleCode): string {
  return formatIsoDate(isoDate, locale, { month: 'short' }) ?? isoDate.trim();
}

export function formatDayMonth(isoDate: string, locale: LocaleCode): string {
  return formatIsoDate(isoDate, locale, { month: 'long' }) ?? isoDate.trim();
}

export function formatEventTime(time: string): string {
  const [hStr, mStr] = time.split(':');
  const h = Number.parseInt(hStr ?? '', 10);
  const min = Number.parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h) || Number.isNaN(min)) return time;
  return min === 0 ? `${h}h` : `${h}h${String(min).padStart(2, '0')}`;
}

export function formatEventDateLong(
  isoDate: string,
  time: string,
  locale: LocaleCode,
  joiner: string,
  { keepsake = false }: { keepsake?: boolean } = {}
): string {
  const datePart = formatIsoDate(isoDate, locale, {
    weekday: 'long',
    month: keepsake ? 'long' : 'short',
    ...(keepsake && { year: 'numeric' }),
  });
  if (datePart === null) return isoDate.trim();
  const dateTime = `${datePart} ${joiner} ${formatEventTime(time)}`;
  return !keepsake && eventTimeNeedsZone({ date: isoDate.trim(), time })
    ? t('events.detail.parisTime', { value: dateTime }, locale)
    : dateTime;
}

export function formatEventTitleDate(isoDate: string, locale: LocaleCode): string {
  return formatIsoDate(isoDate, locale, { weekday: 'long', month: 'long' }) ?? isoDate.trim();
}
