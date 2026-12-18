import type { ApiSchemas } from '@/shared/api/contract';
import type { LocaleCode } from '@/shared/i18n';

export type ServiceHistory = ApiSchemas['ServiceStatusHistoryResponse'];
export type ServiceHistoryDay = ApiSchemas['ServiceStatusDayResponse'];
export type ServiceHistoryIncident = ApiSchemas['ServiceIncidentResponse'];
export type ServiceHistoryComponent = ApiSchemas['ServiceComponent'];
type ComponentDay = ApiSchemas['ServiceComponentDayResponse'];

export type DayTone = 'none' | 'ok' | 'short' | 'long';

export const SHORT_OUTAGE_LIMIT_MINUTES = 15;

export const LATENCY_GRID_MS = 500;

const PARIS = 'Europe/Paris';

const PARIS_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: PARIS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function dayToneOf({ measuredMinutes, downMinutes }: ComponentDay): DayTone {
  if (measuredMinutes === 0) return 'none';
  if (downMinutes === 0) return 'ok';
  return downMinutes < SHORT_OUTAGE_LIMIT_MINUTES ? 'short' : 'long';
}

export function uptimeOf(
  days: readonly ServiceHistoryDay[],
  component: ServiceHistoryComponent
): { ratio: number | null; measuredDays: number } {
  let measuredMinutes = 0;
  let downMinutes = 0;
  let measuredDays = 0;
  for (const day of days) {
    const state = day[component];
    if (state.measuredMinutes === 0) continue;
    measuredDays += 1;
    measuredMinutes += state.measuredMinutes;
    downMinutes += state.downMinutes;
  }
  return {
    ratio: measuredMinutes === 0 ? null : 1 - downMinutes / measuredMinutes,
    measuredDays,
  };
}

export function formatUptime(ratio: number, locale: LocaleCode): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(
    Math.floor(ratio * 10_000) / 10_000
  );
}

export function parisDateOf(instant: string): string {
  return PARIS_DATE.format(new Date(instant));
}

export function parisTimeOf(instant: string, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: PARIS,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

function noonOf(date: string): Date {
  return new Date(`${date}T12:00:00Z`);
}

export function formatDayLong(date: string, locale: LocaleCode): string {
  const label = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(noonOf(date));
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

export function formatIncidentDay(instant: string, locale: LocaleCode): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: PARIS,
    day: 'numeric',
    month: 'short',
  }).format(new Date(instant));
}

export function incidentsOfDay(
  incidents: readonly ServiceHistoryIncident[],
  component: ServiceHistoryComponent,
  date: string,
  now: string
): ServiceHistoryIncident[] {
  return incidents.filter(
    (incident) =>
      incident.component === component &&
      parisDateOf(incident.startedAt) <= date &&
      parisDateOf(incident.endedAt ?? now) >= date
  );
}

export function durationPartsOf(totalMinutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}

export function latencyScaleOf(days: readonly ServiceHistoryDay[]): number {
  return days.reduce((scale, day) => Math.max(scale, day.medianLatencyMs ?? 0), LATENCY_GRID_MS);
}
