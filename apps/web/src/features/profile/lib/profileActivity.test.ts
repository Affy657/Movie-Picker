import { describe, it, expect } from 'vitest';
import {
  GENRES_MIN_PROPOSED,
  STREAK_MIN_WEEKS,
  monthlyActivity,
  showsStreak,
  shownGenres,
} from './profileActivity';

function days(counts: number[], startDate: string): { date: string; count: number }[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  return counts.map((count, i) => {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    return { date: d.toISOString().slice(0, 10), count };
  });
}

describe('monthlyActivity', () => {
  it('returns no month for no point', () => {
    expect(monthlyActivity([])).toEqual([]);
  });

  it('adds up the movie nights of each calendar month, in order', () => {
    const points = [
      { date: '2026-06-01', count: 1 },
      { date: '2026-06-30', count: 2 },
      { date: '2026-07-01', count: 0 },
      { date: '2026-07-31', count: 4 },
    ];
    expect(monthlyActivity(points).map(({ year, month, count }) => [year, month, count])).toEqual([
      [2026, 5, 3],
      [2026, 6, 4],
    ]);
  });

  it('flags a first month that starts after its first day', () => {
    const months = monthlyActivity(days(Array(10).fill(0), '2026-05-25'));
    expect(months.map((m) => m.startsMidMonth)).toEqual([true, false]);
  });

  it('flags a last month that ends before its last day as still in progress', () => {
    const months = monthlyActivity(days(Array(61).fill(0), '2026-10-01'));
    expect(months.map((m) => m.inProgress)).toEqual([false, false]);
    const cut = monthlyActivity(days(Array(52).fill(0), '2026-10-01'));
    expect(cut.map((m) => m.inProgress)).toEqual([false, true]);
  });

  it('keeps a month without any movie night, at zero', () => {
    const points = [
      { date: '2026-06-01', count: 2 },
      { date: '2026-07-01', count: 0 },
      { date: '2026-08-01', count: 1 },
    ];
    expect(monthlyActivity(points).map((m) => m.count)).toEqual([2, 0, 1]);
  });
});

describe('showsStreak', () => {
  it('shows a streak from two weeks in a row', () => {
    expect(STREAK_MIN_WEEKS).toBe(2);
    expect(showsStreak(2)).toBe(true);
  });

  it('hides a streak of a single week or a broken one', () => {
    expect(showsStreak(1)).toBe(false);
    expect(showsStreak(0)).toBe(false);
  });
});

describe('shownGenres', () => {
  const genres = [
    { genreId: 18, count: 9 },
    { genreId: 878, count: 0 },
    { genreId: 35, count: 7 },
    { genreId: 53, count: 6 },
    { genreId: 12, count: 5 },
    { genreId: 27, count: 4 },
    { genreId: 9648, count: 3 },
  ];

  it('keeps the five first genres that count at least one movie, in the order received', () => {
    expect(shownGenres(genres, 12).map((genre) => genre.genreId)).toEqual([18, 35, 53, 12, 27]);
  });

  it('shows no genre before five proposed movies', () => {
    expect(GENRES_MIN_PROPOSED).toBe(5);
    expect(shownGenres(genres, 4)).toEqual([]);
  });
});
