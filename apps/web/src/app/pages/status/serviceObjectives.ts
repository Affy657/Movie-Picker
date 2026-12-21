import { fetchApi } from '@/shared/api/client';
import type { ApiSchemas } from '@/shared/api/contract';
import type { LocaleCode } from '@/shared/i18n';

export type ServiceObjectives = ApiSchemas['ServiceObjectivesResponse'];
export type ServiceObjective = ApiSchemas['ServiceObjectiveResponse'];
export type BudgetTone = 'healthy' | 'low' | 'exhausted';

export const SERVICE_OBJECTIVES_QUERY_KEY = ['service-status-objectives'] as const;

export const LOW_BUDGET = 0.25;

export const BUDGET_CHART_WIDTH = 600;

export const BUDGET_CHART_HEIGHT = 64;

const ROUNDING_SLACK = 1e-9;

export function fetchServiceObjectives({ signal }: { signal?: AbortSignal } = {}) {
  return fetchApi<ServiceObjectives>('/status/objectives', { signal });
}

export function budgetToneOf(remaining: number): BudgetTone {
  if (remaining <= 0) return 'exhausted';
  return remaining < LOW_BUDGET ? 'low' : 'healthy';
}

function coordinate(value: number): number {
  return Math.round(value * 100) / 100;
}

function heightOf(remaining: number): number {
  return coordinate(BUDGET_CHART_HEIGHT * (1 - Math.min(Math.max(remaining, 0), 1)));
}

export function budgetChartOf(
  byDay: readonly (number | null)[]
): { line: string; area: string } | null {
  const first = byDay.findIndex((remaining) => remaining !== null);
  if (first < 0) return null;
  const step = BUDGET_CHART_WIDTH / byDay.length;
  const start = coordinate(first * step);
  const segments = [`M${start},${heightOf(1)}`];
  byDay.forEach((remaining, index) => {
    if (remaining === null) return;
    segments.push(`L${coordinate((index + 1) * step)},${heightOf(remaining)}`);
  });
  const line = segments.join(' ');
  return {
    line,
    area: `${line} L${BUDGET_CHART_WIDTH},${BUDGET_CHART_HEIGHT} L${start},${BUDGET_CHART_HEIGHT} Z`,
  };
}

export function formatGoal(goal: number, locale: LocaleCode): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(goal);
}

export function formatBudget(remaining: number, locale: LocaleCode): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(
    Math.floor(remaining * 100 + ROUNDING_SLACK) / 100
  );
}
