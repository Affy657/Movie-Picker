import type { DailyActivityPoint, GenreCount } from '@/features/profile/api/userStatsApi';

export const STREAK_MIN_WEEKS = 2;
export const GENRES_MIN_PROPOSED = 5;
const GENRES_SHOWN = 5;

export interface MonthActivity {
  year: number;
  month: number;
  count: number;
  startsMidMonth: boolean;
  inProgress: boolean;
}

function utcDate(iso: string): Date | null {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

export function monthlyActivity(points: readonly DailyActivityPoint[]): MonthActivity[] {
  const months: MonthActivity[] = [];
  let lastDay = 0;
  for (const point of points) {
    const date = utcDate(point.date);
    if (!date) continue;
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const current = months.at(-1);
    if (current?.year === year && current.month === month) {
      current.count += point.count;
    } else {
      months.push({
        year,
        month,
        count: point.count,
        startsMidMonth: months.length === 0 && date.getUTCDate() > 1,
        inProgress: false,
      });
    }
    lastDay = date.getUTCDate();
  }
  const last = months.at(-1);
  if (last) last.inProgress = lastDay < lastDayOfMonth(last.year, last.month);
  return months;
}

export function showsStreak(weeks: number): boolean {
  return weeks >= STREAK_MIN_WEEKS;
}

export function shownGenres(genres: readonly GenreCount[], moviesProposed: number): GenreCount[] {
  if (moviesProposed < GENRES_MIN_PROPOSED) return [];
  return genres.filter((genre) => genre.count > 0).slice(0, GENRES_SHOWN);
}
