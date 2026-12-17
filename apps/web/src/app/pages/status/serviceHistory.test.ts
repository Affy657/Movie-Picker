import { describe, expect, it } from 'vitest';
import type { ApiSchemas } from '@/shared/api/contract';
import {
  dayToneOf,
  durationPartsOf,
  formatDayLong,
  formatIncidentDay,
  formatUptime,
  incidentsOfDay,
  latencyScaleOf,
  parisDateOf,
  parisTimeOf,
  uptimeOf,
} from './serviceHistory';

type Day = ApiSchemas['ServiceStatusDayResponse'];
type Incident = ApiSchemas['ServiceIncidentResponse'];

const measured = (downMinutes: number, measuredMinutes = 1440) => ({
  measuredMinutes,
  downMinutes,
});

const UNMEASURED = { measuredMinutes: 0, downMinutes: 0 };

function day(date: string, api: Day['api'], medianLatencyMs: number | null = null): Day {
  return {
    date,
    site: measured(0),
    api,
    database: UNMEASURED,
    medianLatencyMs,
    versions: [],
  };
}

function incident(overrides: Partial<Incident>): Incident {
  return {
    component: 'api',
    startedAt: '2026-10-16T01:10:00Z',
    endedAt: '2026-10-16T01:35:00Z',
    durationMinutes: 25,
    version: '1.33.0',
    ...overrides,
  };
}

describe('dayToneOf', () => {
  it.each([
    [UNMEASURED, 'none'],
    [measured(0), 'ok'],
    [measured(14), 'short'],
    [measured(15), 'long'],
  ] as const)('reads %o as %s', (componentDay, tone) => {
    expect(dayToneOf(componentDay)).toBe(tone);
  });
});

describe('uptimeOf', () => {
  it('counts only the minutes that were measured', () => {
    const days = [day('2026-12-15', UNMEASURED), day('2026-12-16', measured(36, 1440))];

    expect(uptimeOf(days, 'api')).toEqual({ ratio: 1 - 36 / 1440, measuredDays: 1 });
  });

  it('has no ratio before the first sample', () => {
    expect(uptimeOf([day('2026-12-16', UNMEASURED)], 'api')).toEqual({
      ratio: null,
      measuredDays: 0,
    });
  });
});

describe('formatUptime', () => {
  it('never rounds a short outage up to a full hundred percent', () => {
    expect(formatUptime(0.999_99, 'en')).toBe('99.99%');
  });

  it('writes the French percent sign after a space', () => {
    expect(formatUptime(0.9997, 'fr')).toMatch(/^99,97\s%$/u);
  });
});

describe('dates and times in Paris', () => {
  it('gives the Paris date of an instant', () => {
    expect(parisDateOf('2026-10-15T22:30:00Z')).toBe('2026-10-16');
  });

  it('gives the Paris wall clock of an instant', () => {
    expect(parisTimeOf('2026-10-16T01:10:00Z', 'fr')).toBe('03:10');
  });

  it('names a day with its weekday, capitalised', () => {
    expect(formatDayLong('2026-10-16', 'fr')).toBe('Vendredi 16 octobre');
    expect(formatDayLong('2026-10-16', 'en')).toBe('Friday, October 16');
  });

  it('dates an incident by its Paris day', () => {
    expect(formatIncidentDay('2026-12-11T23:30:00Z', 'fr')).toBe('12 déc.');
  });
});

describe('incidentsOfDay', () => {
  it('keeps the incidents of the component that touch the day', () => {
    const overnight = incident({
      startedAt: '2026-10-15T21:50:00Z',
      endedAt: '2026-10-15T22:10:00Z',
    });
    const otherDay = incident({
      startedAt: '2026-10-18T10:00:00Z',
      endedAt: '2026-10-18T10:10:00Z',
    });
    const database = incident({ component: 'database' });
    const incidents = [overnight, otherDay, database];

    expect(incidentsOfDay(incidents, 'api', '2026-10-15', '2026-10-17T00:00:00Z')).toEqual([
      overnight,
    ]);
    expect(incidentsOfDay(incidents, 'api', '2026-10-16', '2026-10-17T00:00:00Z')).toEqual([
      overnight,
    ]);
  });

  it('stretches an ongoing incident to now', () => {
    const ongoing = incident({ startedAt: '2026-10-15T10:00:00Z', endedAt: null });

    expect(incidentsOfDay([ongoing], 'api', '2026-10-16', '2026-10-16T09:00:00Z')).toEqual([
      ongoing,
    ]);
  });
});

describe('durationPartsOf', () => {
  it.each([
    [5, { hours: 0, minutes: 5 }],
    [65, { hours: 1, minutes: 5 }],
    [120, { hours: 2, minutes: 0 }],
  ] as const)('splits %d minutes', (minutes, parts) => {
    expect(durationPartsOf(minutes)).toEqual(parts);
  });
});

describe('latencyScaleOf', () => {
  it('keeps the 500 ms line in view when every day is faster', () => {
    expect(latencyScaleOf([day('2026-12-16', measured(0), 160)])).toBe(500);
  });

  it('grows with the slowest day', () => {
    expect(
      latencyScaleOf([day('2026-12-15', measured(0), 160), day('2026-12-16', measured(0), 820)])
    ).toBe(820);
  });
});
