const PARIS_DAY = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const DAY_MS = 86_400_000;
const DAYS_PER_WEEK = 7;
const DAYS_FROM_SUNDAY_TO_MONDAY = 6;

export function popcornWeekKey(now: Date): string {
  const parts = PARIS_DAY.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((entry) => entry.type === type)?.value ?? 0);
  const parisDay = new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
  const sinceMonday = (parisDay.getUTCDay() + DAYS_FROM_SUNDAY_TO_MONDAY) % DAYS_PER_WEEK;
  return new Date(parisDay.getTime() - sinceMonday * DAY_MS).toISOString().slice(0, 10);
}

function hashWeek(day: string): number {
  let hash = 2166136261;
  for (const character of day) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function popcornWeeklyRandom(day: string): () => number {
  let state = hashWeek(day);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
