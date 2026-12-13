import { describe, expect, it } from 'vitest';
import {
  sliceIndexAt,
  wheelColorIndex,
  wheelSlices,
  wheelTargetRotation,
  wheelTimeline,
  WHEEL_WINNER_BEAT_MS,
} from './wheelGeometry';

const FULL_TURN = 2 * Math.PI;

describe('wheelSlices', () => {
  it('splits the wheel evenly when no weights are given', () => {
    const slices = wheelSlices(4, undefined);

    expect(slices.map((slice) => slice.sweep)).toEqual(Array(4).fill(FULL_TURN / 4));
    expect(slices[2]!.start).toBeCloseTo(Math.PI);
  });

  it('sizes each slice in proportion to its weight', () => {
    const sweeps = wheelSlices(3, [1, 5, 2]).map((slice) => slice.sweep);

    expect(sweeps[0]).toBeCloseTo(FULL_TURN / 8);
    expect(sweeps[1]).toBeCloseTo((FULL_TURN * 5) / 8);
    expect(sweeps[2]).toBeCloseTo((FULL_TURN * 2) / 8);
  });
});

describe('sliceIndexAt', () => {
  const slices = wheelSlices(4, undefined);

  it.each([
    { rotation: 0, expected: 0 },
    { rotation: -FULL_TURN / 4 - 0.1, expected: 1 },
    { rotation: FULL_TURN / 4 - 0.1, expected: 3 },
    { rotation: 8 * FULL_TURN + 0.1, expected: 3 },
  ])('finds slice $expected under the pointer at rotation $rotation', ({ rotation, expected }) => {
    expect(sliceIndexAt(rotation, slices)).toBe(expected);
  });
});

describe('wheelTargetRotation', () => {
  it.each([
    { winnerIndex: 0, jitter: 0.5 },
    { winnerIndex: 0, jitter: -0.5 },
    { winnerIndex: 2, jitter: 0.5 },
    { winnerIndex: 3, jitter: -0.5 },
  ])(
    'stops inside the narrow slice of film $winnerIndex (jitter $jitter)',
    ({ winnerIndex, jitter }) => {
      const slices = wheelSlices(4, [1, 9, 1, 1]);

      const rotation = wheelTargetRotation(slices, winnerIndex, jitter);

      expect(sliceIndexAt(rotation, slices)).toBe(winnerIndex);
      expect(rotation).toBeGreaterThan(7 * FULL_TURN);
    }
  );
});

describe('wheelColorIndex', () => {
  it('cycles through the palette', () => {
    expect([0, 1, 5, 6, 7].map((index) => wheelColorIndex(index, 12, 6))).toEqual([0, 1, 5, 0, 1]);
  });

  it.each([2, 3, 7, 8, 13, 19, 22])(
    'never paints two neighbouring slices alike on a wheel of %i films',
    (count) => {
      const colors = Array.from({ length: count }, (_, index) => wheelColorIndex(index, count, 6));

      colors.forEach((color, index) => {
        expect(color).not.toBe(colors[(index + 1) % count]);
      });
    }
  );
});

describe('wheelTimeline', () => {
  it('keeps the last moments of the draw to light up the winning slice', () => {
    expect(wheelTimeline(7500)).toEqual({
      spinMs: 7500 - WHEEL_WINNER_BEAT_MS,
      beatMs: WHEEL_WINNER_BEAT_MS,
    });
  });

  it('shortens the winning beat on a short replay so the wheel still turns', () => {
    const { spinMs, beatMs } = wheelTimeline(2000);

    expect(spinMs + beatMs).toBe(2000);
    expect(spinMs).toBeGreaterThan(beatMs);
  });
});
