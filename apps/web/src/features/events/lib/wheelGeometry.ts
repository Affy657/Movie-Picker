export type WheelSlice = Readonly<{ start: number; sweep: number }>;

const FULL_TURN = 2 * Math.PI;
const SPIN_ROTATIONS = 8;
const JITTER_SHARE_OF_SLICE = 0.4;
const BEAT_SHARE_OF_SHORT_SPIN = 0.3;

export const WHEEL_WINNER_BEAT_MS = 1200;

export function wheelSlices(count: number, weights: readonly number[] | undefined): WheelSlice[] {
  const sliceWeights = Array.from({ length: count }, (_, i) => weights?.[i] ?? 1);
  const totalWeight = sliceWeights.reduce((sum, weight) => sum + weight, 0);
  const slices: WheelSlice[] = [];
  let start = 0;
  for (const weight of sliceWeights) {
    const sweep = (weight / totalWeight) * FULL_TURN;
    slices.push({ start, sweep });
    start += sweep;
  }
  return slices;
}

export function sliceIndexAt(rotation: number, slices: readonly WheelSlice[]): number {
  const underPointer = ((-rotation % FULL_TURN) + FULL_TURN) % FULL_TURN;
  const index = slices.findIndex(
    (slice) => underPointer >= slice.start && underPointer < slice.start + slice.sweep
  );
  return index === -1 ? slices.length - 1 : index;
}

export function wheelTargetRotation(
  slices: readonly WheelSlice[],
  winnerIndex: number,
  jitterUnit: number
): number {
  const winner = slices[winnerIndex] ?? slices[0];
  if (!winner) return 0;
  const jitter = jitterUnit * winner.sweep * JITTER_SHARE_OF_SLICE;
  return SPIN_ROTATIONS * FULL_TURN - (winner.start + winner.sweep / 2) + jitter;
}

export function wheelColorIndex(index: number, count: number, paletteSize: number): number {
  const isLast = index === count - 1;
  const wouldMatchFirst = count > 1 && count % paletteSize === 1;
  if (isLast && wouldMatchFirst) return 1 % paletteSize;
  return index % paletteSize;
}

export function wheelTimeline(durationMs: number): { spinMs: number; beatMs: number } {
  const beatMs = Math.min(WHEEL_WINNER_BEAT_MS, Math.round(durationMs * BEAT_SHARE_OF_SHORT_SPIN));
  return { spinMs: durationMs - beatMs, beatMs };
}
