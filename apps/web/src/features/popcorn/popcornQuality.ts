const MAX_DENSITY = 2;
const DENSITY_STEPS = [2, 1.5, 1] as const;
const WINDOW_FRAMES = 60;
const LATE_FACTOR = 1.5;
const LATE_SHARE = 0.25;
const REFERENCE_RANK = 0.1;

export function popcornStartDensity(devicePixelRatio: number): number {
  return Math.min(Math.max(devicePixelRatio || 1, 1), MAX_DENSITY);
}

export function nextPopcornDensity(density: number): number {
  return DENSITY_STEPS.find((step) => step < density) ?? 1;
}

export type PopcornFrameWatch = { record: (intervalMs: number) => boolean };

export function createPopcornFrameWatch(): PopcornFrameWatch {
  let intervals: number[] = [];
  return {
    record(intervalMs) {
      intervals.push(intervalMs);
      if (intervals.length < WINDOW_FRAMES) return false;
      const sorted = [...intervals].sort((left, right) => left - right);
      const reference = sorted[Math.floor(sorted.length * REFERENCE_RANK)] ?? intervalMs;
      const late = intervals.filter((interval) => interval > reference * LATE_FACTOR).length;
      intervals = [];
      return late > WINDOW_FRAMES * LATE_SHARE;
    },
  };
}
