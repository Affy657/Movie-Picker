import type { MyEventSummary } from '@/features/events/types';
import type { Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import { daysUntilEventDate } from '@/shared/utils/formatRelativeEventDate';
import { formatEventTime, formatMyEventsListDate } from '@/shared/utils/formatMyEventsListDate';
import { normalizeMyEventLifecycle } from '@/shared/utils/myEventLifecycle';

export type HomeNightStage = 'propose' | 'vote' | 'open' | 'spin' | 'winner' | 'pending' | 'rate';

const RATING_WINDOW_DAYS = 7;
const EVENING_STARTS_AT_HOUR = 17;

function startsAt(event: MyEventSummary): string {
  return `${event.date}T${event.time || '00:00'}`;
}

function soonestOf(events: readonly MyEventSummary[]): MyEventSummary | null {
  return events.reduce<MyEventSummary | null>(
    (best, event) => (best === null || startsAt(event) < startsAt(best) ? event : best),
    null
  );
}

function latestOf(events: readonly MyEventSummary[]): MyEventSummary | null {
  return events.reduce<MyEventSummary | null>(
    (best, event) => (best === null || startsAt(event) > startsAt(best) ? event : best),
    null
  );
}

function lifecycleOf(event: MyEventSummary) {
  return normalizeMyEventLifecycle(event.lifecycle);
}

export function pickActiveHomeNight(events: readonly MyEventSummary[]): MyEventSummary | null {
  return (
    soonestOf(events.filter((event) => lifecycleOf(event) === 'live')) ??
    soonestOf(events.filter((event) => lifecycleOf(event) === 'pending' && event.isCreator)) ??
    soonestOf(events.filter((event) => lifecycleOf(event) === 'upcoming'))
  );
}

function stillToRate(event: MyEventSummary): boolean {
  if (lifecycleOf(event) !== 'finished' || !event.hasWinnerToRate) return false;
  const days = daysUntilEventDate(event.date);
  return days !== null && days >= -RATING_WINDOW_DAYS;
}

export function pickFinishedHomeNight(events: readonly MyEventSummary[]): MyEventSummary | null {
  return latestOf(events.filter(stillToRate));
}

function openNightStage(event: MyEventSummary, live: boolean): HomeNightStage {
  if ((event.winnerMovies?.length ?? 0) > 0) return 'winner';
  if ((event.movieCount ?? 0) === 0) return 'propose';
  if (live && event.isCreator) return 'spin';
  return event.hasVoted ? 'open' : 'vote';
}

export function homeNightStage(event: MyEventSummary): HomeNightStage {
  const lifecycle = lifecycleOf(event);
  if (lifecycle === 'pending') return 'pending';
  if (lifecycle === 'finished') return 'rate';
  return openNightStage(event, lifecycle === 'live');
}

function nearDayLabel(event: MyEventSummary, t: Translate): string | null {
  const days = daysUntilEventDate(event.date);
  if (days === 1) return t('home.night.tomorrow');
  if (days === -1) return t('home.night.yesterday');
  if (days !== 0) return null;
  const hour = Number.parseInt(event.time, 10);
  return t(hour >= EVENING_STARTS_AT_HOUR ? 'home.night.tonight' : 'home.night.today');
}

function upperFirst(value: string, locale: LocaleCode): string {
  return value.charAt(0).toLocaleUpperCase(locale) + value.slice(1);
}

export function homeNightWhen(event: MyEventSummary, locale: LocaleCode, t: Translate): string {
  const day =
    nearDayLabel(event, t) ?? upperFirst(formatMyEventsListDate(event.date, locale), locale);
  if (lifecycleOf(event) === 'finished') return day;
  return t('home.night.dayAndTime', { day, time: formatEventTime(event.time) });
}
