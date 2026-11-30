const DECEMBER = 11;
const JANUARY = 0;

export function reviewYearShownOn(now: Date): number | null {
  const month = now.getUTCMonth();
  if (month === DECEMBER) return now.getUTCFullYear();
  if (month === JANUARY) return now.getUTCFullYear() - 1;
  return null;
}
