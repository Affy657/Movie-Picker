import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatAdminDateTime,
  formatAdminDay,
  formatAdminDayOfMonth,
  formatAdminTime,
  isToday,
} from './adminDates';

describe('adminDates', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 21, 12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('writes the time the French way, with a non-breaking h', () => {
    expect(formatAdminTime(new Date(2026, 11, 21, 9, 5).toISOString(), 'fr')).toBe(
      '9\u00a0h\u00a005'
    );
    expect(formatAdminTime(new Date(2026, 11, 21, 19, 42).toISOString(), 'en')).toBe('19:42');
  });

  it('leaves the year out for the current one only', () => {
    expect(formatAdminDay(new Date(2026, 11, 1, 10).toISOString(), 'fr')).toBe('1 déc.');
    expect(formatAdminDay(new Date(2025, 2, 19, 10).toISOString(), 'fr')).toBe('19 mars 2025');
    expect(formatAdminDay(new Date(2026, 11, 1, 10).toISOString(), 'en')).toBe('1 Dec');
  });

  it('leaves the year out of a date that the next three months hold, even across the new year', () => {
    expect(formatAdminDayOfMonth(new Date(2027, 2, 19, 10).toISOString(), 'fr')).toBe('19 mars');
    expect(formatAdminDayOfMonth(new Date(2027, 0, 4, 10).toISOString(), 'en')).toBe('4 Jan');
  });

  it('joins the day and the time', () => {
    expect(formatAdminDateTime(new Date(2026, 11, 15, 22, 40).toISOString(), 'fr')).toBe(
      '15 déc., 22\u00a0h\u00a040'
    );
  });

  it('tells today apart', () => {
    expect(isToday(new Date(2026, 11, 21, 0, 30).toISOString())).toBe(true);
    expect(isToday(new Date(2026, 11, 20, 23, 30).toISOString())).toBe(false);
  });
});
